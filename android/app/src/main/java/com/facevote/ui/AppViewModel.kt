package com.facevote.ui

import android.util.Patterns
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.facevote.data.repository.BallotReceiptResult
import com.facevote.data.repository.VoterBallotRepository
import com.facevote.data.repository.VoterElectionCardItem
import com.facevote.ui.auth.AuthFormState
import com.facevote.ui.auth.UserRole
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseAuthException
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.ListenerRegistration
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import java.security.MessageDigest

/**
 * Single top-level destination state driven by Firebase Auth + real-time users/{uid} listener.
 */
sealed interface AppDestinationState {
    data object Loading : AppDestinationState
    data object Unauthenticated : AppDestinationState
    data class VoterNeedsFaceEnrollment(val uid: String, val email: String) : AppDestinationState
    data class VoterDashboard(val uid: String, val email: String) : AppDestinationState
    data class AdminConsole(val uid: String, val email: String) : AppDestinationState
}

data class AppState(
    val destination: AppDestinationState = AppDestinationState.Loading,
    val authForm: AuthFormState = AuthFormState(),
    val activeElections: List<VoterElectionCardItem> = emptyList(),
    val votedReceiptsByElection: Map<String, BallotReceiptResult> = emptyMap(),
    val isSyncingElections: Boolean = false,
    val syncErrorMessage: String? = null,
    val isDebugHudEnabled: Boolean = false,
    val similarityThreshold: Float = 0.78f,
    val isRunningDemoReset: Boolean = false,
    val demoStatusMessage: String? = null
)

/**
 * Unified root state-holder synchronizing:
 * 1) Firebase Auth session & role (Voter vs Admin)
 * 2) Real-time users/{uid}.isFaceEnrolled status for automatic onboarding routing
 * 3) Real-time active elections + deterministic votes/${electionId}_${uid} participation receipts
 */
class AppViewModel(
    private val auth: FirebaseAuth = FirebaseAuth.getInstance(),
    private val firestore: FirebaseFirestore = FirebaseFirestore.getInstance(),
    private val voterRepository: VoterBallotRepository = VoterBallotRepository()
) : ViewModel() {

    private val _appState = MutableStateFlow(AppState())
    val appState: StateFlow<AppState> = _appState.asStateFlow()

    private var userDocListener: ListenerRegistration? = null
    private var electionsSyncJob: Job? = null
    private var observedUid: String? = null

    private val authListener = FirebaseAuth.AuthStateListener { firebaseAuth ->
        val user = firebaseAuth.currentUser
        if (user == null) {
            clearUserListeners()
            _appState.update {
                it.copy(
                    destination = AppDestinationState.Unauthenticated,
                    activeElections = emptyList(),
                    votedReceiptsByElection = emptyMap(),
                    isSyncingElections = false,
                    syncErrorMessage = null
                )
            }
        } else if (observedUid != user.uid) {
            attachUserSessionListeners(uid = user.uid, email = user.email.orEmpty())
        }
    }

    init {
        auth.addAuthStateListener(authListener)
    }

    private fun attachUserSessionListeners(uid: String, email: String) {
        clearUserListeners()
        observedUid = uid
        _appState.update {
            it.copy(destination = AppDestinationState.Loading, isSyncingElections = true)
        }

        userDocListener = firestore.collection("users").document(uid)
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    _appState.update {
                        it.copy(
                            syncErrorMessage = error.localizedMessage ?: "Failed to sync user profile.",
                            isSyncingElections = false
                        )
                    }
                    return@addSnapshotListener
                }

                val roleString = snapshot?.getString("role") ?: UserRole.VOTER.name
                val role = if (roleString == UserRole.ADMIN.name) UserRole.ADMIN else UserRole.VOTER
                val isFaceEnrolled = snapshot?.getBoolean("isFaceEnrolled") == true

                val nextDestination = when {
                    role == UserRole.ADMIN -> AppDestinationState.AdminConsole(uid, email)
                    !isFaceEnrolled -> AppDestinationState.VoterNeedsFaceEnrollment(uid, email)
                    else -> AppDestinationState.VoterDashboard(uid, email)
                }

                _appState.update { it.copy(destination = nextDestination) }
            }

        electionsSyncJob = viewModelScope.launch {
            voterRepository.observeActiveElections(uid)
                .catch { ex ->
                    _appState.update {
                        it.copy(
                            isSyncingElections = false,
                            syncErrorMessage = ex.localizedMessage ?: "Failed to sync elections."
                        )
                    }
                }
                .collect { items ->
                    val receipts = items
                        .filter { it.hasVoted && it.receiptCode != null }
                        .associate { item ->
                            item.electionId to BallotReceiptResult(
                                electionId = item.electionId,
                                electionTitle = item.title,
                                receiptCode = item.receiptCode.orEmpty(),
                                castAtIso = item.castAtIso.orEmpty()
                            )
                        }

                    _appState.update {
                        it.copy(
                            activeElections = items,
                            votedReceiptsByElection = receipts,
                            isSyncingElections = false,
                            syncErrorMessage = null
                        )
                    }
                }
        }
    }

    private fun clearUserListeners() {
        observedUid = null
        userDocListener?.remove()
        userDocListener = null
        electionsSyncJob?.cancel()
        electionsSyncJob = null
    }

    fun hasVotedInElection(electionId: String): Boolean {
        return _appState.value.votedReceiptsByElection.containsKey(electionId)
    }

    fun receiptForElection(electionId: String): BallotReceiptResult? {
        return _appState.value.votedReceiptsByElection[electionId]
    }

    fun toggleDebugHud(enabled: Boolean) {
        _appState.update { it.copy(isDebugHudEnabled = enabled) }
    }

    fun setSimilarityThreshold(threshold: Float) {
        _appState.update {
            it.copy(similarityThreshold = threshold.coerceIn(0.70f, 0.95f))
        }
    }

    fun clearDemoStatus() {
        _appState.update { it.copy(demoStatusMessage = null) }
    }

    /**
     * Step 10 Viva Utility: Clears this demo account's cast vote documents so the
     * presenter can re-run face verification and ballot casting without a new email.
     */
    fun resetMyVotesForDemo() {
        val uid = auth.currentUser?.uid ?: return
        viewModelScope.launch {
            _appState.update { it.copy(isRunningDemoReset = true, demoStatusMessage = null) }
            try {
                val voteDocs = firestore.collection("votes")
                    .whereEqualTo("uid", uid)
                    .get()
                    .await()
                if (!voteDocs.isEmpty) {
                    val batch = firestore.batch()
                    voteDocs.documents.forEach { batch.delete(it.reference) }
                    batch.commit().await()
                }
                _appState.update {
                    it.copy(
                        isRunningDemoReset = false,
                        demoStatusMessage = "Vote lock cleared (${voteDocs.size()} vote doc(s) reset)."
                    )
                }
            } catch (ex: Exception) {
                _appState.update {
                    it.copy(
                        isRunningDemoReset = false,
                        demoStatusMessage = ex.localizedMessage ?: "Reset blocked by Firestore rules."
                    )
                }
            }
        }
    }

    /**
     * Step 10 Viva Utility: Marks face template as RESET_PENDING and sets
     * users/{uid}.isFaceEnrolled = false, routing immediately to Face Enrollment.
     */
    fun resetMyFaceEnrollmentForDemo() {
        val uid = auth.currentUser?.uid ?: return
        viewModelScope.launch {
            _appState.update { it.copy(isRunningDemoReset = true, demoStatusMessage = null) }
            try {
                val batch = firestore.batch()
                val templateRef = firestore.collection("face_templates").document(uid)
                val templateSnap = templateRef.get().await()
                if (templateSnap.exists()) {
                    batch.update(templateRef, "templateStatus", "RESET_PENDING")
                }
                batch.update(
                    firestore.collection("users").document(uid),
                    mapOf(
                        "isFaceEnrolled" to false,
                        "enrollmentStatus" to "PENDING",
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                )
                batch.commit().await()
                _appState.update {
                    it.copy(
                        isRunningDemoReset = false,
                        demoStatusMessage = "Face enrollment reset. Routing to 3-frame enrollment."
                    )
                }
            } catch (ex: Exception) {
                _appState.update {
                    it.copy(
                        isRunningDemoReset = false,
                        demoStatusMessage = ex.localizedMessage ?: "Face reset blocked by Firestore rules."
                    )
                }
            }
        }
    }

    fun onFullNameChange(value: String) = _appState.update {
        it.copy(authForm = it.authForm.copy(fullName = value, fullNameError = null, authError = null))
    }

    fun onVoterIdChange(value: String) = _appState.update {
        it.copy(authForm = it.authForm.copy(voterId = value, voterIdError = null, authError = null))
    }

    fun onEmailChange(value: String) = _appState.update {
        it.copy(authForm = it.authForm.copy(email = value, emailError = null, authError = null))
    }

    fun onPasswordChange(value: String) = _appState.update {
        it.copy(authForm = it.authForm.copy(password = value, passwordError = null, authError = null))
    }

    fun onConfirmPasswordChange(value: String) = _appState.update {
        it.copy(authForm = it.authForm.copy(confirmPassword = value, confirmPasswordError = null, authError = null))
    }

    fun clearFormErrors() = _appState.update {
        it.copy(
            authForm = it.authForm.copy(
                fullNameError = null,
                voterIdError = null,
                emailError = null,
                passwordError = null,
                confirmPasswordError = null,
                authError = null
            )
        )
    }

    fun signIn() {
        val current = _appState.value.authForm
        val emailErr = validateEmail(current.email)
        val passErr = if (current.password.isBlank()) "Password is required" else null

        if (emailErr != null || passErr != null) {
            _appState.update {
                it.copy(authForm = current.copy(emailError = emailErr, passwordError = passErr))
            }
            return
        }

        viewModelScope.launch {
            _appState.update { it.copy(authForm = current.copy(isLoading = true, authError = null)) }
            try {
                val result = auth.signInWithEmailAndPassword(
                    current.email.trim(),
                    current.password
                ).await()
                val user = result.user ?: error("Authenticated user missing")
                _appState.update { it.copy(authForm = AuthFormState()) }
                attachUserSessionListeners(user.uid, user.email.orEmpty())
            } catch (ex: Exception) {
                _appState.update {
                    it.copy(
                        authForm = current.copy(
                            isLoading = false,
                            authError = mapFirebaseError(ex)
                        )
                    )
                }
            }
        }
    }

    fun signUp() {
        val current = _appState.value.authForm
        val nameErr = if (current.fullName.trim().length < 2) "Enter your full legal name" else null
        val voterIdErr = if (current.voterId.trim().length < 5) "Enter a valid ID (min 5 chars)" else null
        val emailErr = validateEmail(current.email)
        val passErr = validateStrongPassword(current.password)
        val confirmErr = if (current.confirmPassword != current.password) {
            "Passwords do not match"
        } else null

        if (nameErr != null || voterIdErr != null || emailErr != null || passErr != null || confirmErr != null) {
            _appState.update {
                it.copy(
                    authForm = current.copy(
                        fullNameError = nameErr,
                        voterIdError = voterIdErr,
                        emailError = emailErr,
                        passwordError = passErr,
                        confirmPasswordError = confirmErr
                    )
                )
            }
            return
        }

        viewModelScope.launch {
            _appState.update { it.copy(authForm = current.copy(isLoading = true, authError = null)) }
            try {
                val result = auth.createUserWithEmailAndPassword(
                    current.email.trim(),
                    current.password
                ).await()
                val user = result.user ?: error("Created user missing")

                val profilePayload = hashMapOf(
                    "uid" to user.uid,
                    "role" to UserRole.VOTER.name,
                    "fullName" to current.fullName.trim(),
                    "voterIdentifierHash" to sha256Hex(current.voterId.trim().uppercase()),
                    "isFaceEnrolled" to false,
                    "enrollmentStatus" to "PENDING",
                    "faceTemplateVersion" to 0,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
                firestore.collection("users").document(user.uid).set(profilePayload).await()

                _appState.update { it.copy(authForm = AuthFormState()) }
                attachUserSessionListeners(user.uid, user.email.orEmpty())
            } catch (ex: Exception) {
                _appState.update {
                    it.copy(
                        authForm = current.copy(
                            isLoading = false,
                            authError = mapFirebaseError(ex)
                        )
                    )
                }
            }
        }
    }

    fun signOut() {
        clearUserListeners()
        auth.signOut()
        _appState.value = AppState(destination = AppDestinationState.Unauthenticated)
    }

    override fun onCleared() {
        super.onCleared()
        auth.removeAuthStateListener(authListener)
        clearUserListeners()
    }

    private fun validateEmail(email: String): String? {
        val trimmed = email.trim()
        return when {
            trimmed.isEmpty() -> "Email address is required"
            !Patterns.EMAIL_ADDRESS.matcher(trimmed).matches() -> "Enter a valid email address"
            else -> null
        }
    }

    private fun validateStrongPassword(password: String): String? {
        return when {
            password.length < 8 -> "Password must be at least 8 characters"
            !password.any { it.isDigit() } -> "Include at least one number"
            !password.any { it.isUpperCase() } -> "Include at least one uppercase letter"
            else -> null
        }
    }

    private fun sha256Hex(input: String): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(input.toByteArray())
        return digest.joinToString("") { "%02x".format(it) }
    }

    private fun mapFirebaseError(ex: Exception): String {
        return when ((ex as? FirebaseAuthException)?.errorCode) {
            "ERROR_INVALID_CREDENTIAL",
            "ERROR_WRONG_PASSWORD",
            "ERROR_USER_NOT_FOUND" -> "Invalid email or password. Please verify your credentials."
            "ERROR_EMAIL_ALREADY_IN_USE" -> "An account already exists for this email address."
            "ERROR_TOO_MANY_REQUESTS" -> "Too many attempts. Wait a moment before retrying."
            "ERROR_NETWORK_REQUEST_FAILED" -> "Network unavailable. Check your connection."
            else -> ex.localizedMessage ?: "Authentication failed. Please try again."
        }
    }
}
