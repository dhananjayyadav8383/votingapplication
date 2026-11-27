package com.facevote.ui.auth

import android.util.Patterns
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseAuthException
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import java.security.MessageDigest

enum class UserRole { VOTER, ADMIN }

sealed interface AuthSessionState {
    data object Loading : AuthSessionState
    data object Unauthenticated : AuthSessionState
    data class Authenticated(val uid: String, val email: String, val role: UserRole) : AuthSessionState
}

data class AuthFormState(
    val fullName: String = "",
    val voterId: String = "",
    val email: String = "",
    val password: String = "",
    val confirmPassword: String = "",
    val fullNameError: String? = null,
    val voterIdError: String? = null,
    val emailError: String? = null,
    val passwordError: String? = null,
    val confirmPasswordError: String? = null,
    val isLoading: Boolean = false,
    val authError: String? = null
)

class AuthViewModel(
    private val auth: FirebaseAuth = FirebaseAuth.getInstance(),
    private val firestore: FirebaseFirestore = FirebaseFirestore.getInstance()
) : ViewModel() {

    private val _sessionState = MutableStateFlow<AuthSessionState>(AuthSessionState.Loading)
    val sessionState: StateFlow<AuthSessionState> = _sessionState.asStateFlow()

    private val _formState = MutableStateFlow(AuthFormState())
    val formState: StateFlow<AuthFormState> = _formState.asStateFlow()

    init {
        restoreSession()
    }

    private fun restoreSession() {
        val currentUser = auth.currentUser
        if (currentUser == null) {
            _sessionState.value = AuthSessionState.Unauthenticated
            return
        }
        viewModelScope.launch {
            val role = resolveUserRole(currentUser.uid)
            _sessionState.value = AuthSessionState.Authenticated(
                uid = currentUser.uid,
                email = currentUser.email.orEmpty(),
                role = role
            )
        }
    }

    fun onFullNameChange(value: String) = _formState.update {
        it.copy(fullName = value, fullNameError = null, authError = null)
    }

    fun onVoterIdChange(value: String) = _formState.update {
        it.copy(voterId = value, voterIdError = null, authError = null)
    }

    fun onEmailChange(value: String) = _formState.update {
        it.copy(email = value, emailError = null, authError = null)
    }

    fun onPasswordChange(value: String) = _formState.update {
        it.copy(password = value, passwordError = null, authError = null)
    }

    fun onConfirmPasswordChange(value: String) = _formState.update {
        it.copy(confirmPassword = value, confirmPasswordError = null, authError = null)
    }

    fun clearFormErrors() = _formState.update {
        it.copy(
            fullNameError = null,
            voterIdError = null,
            emailError = null,
            passwordError = null,
            confirmPasswordError = null,
            authError = null
        )
    }

    fun signIn() {
        val current = _formState.value
        val emailErr = validateEmail(current.email)
        val passErr = if (current.password.isBlank()) "Password is required" else null

        if (emailErr != null || passErr != null) {
            _formState.update { it.copy(emailError = emailErr, passwordError = passErr) }
            return
        }

        viewModelScope.launch {
            _formState.update { it.copy(isLoading = true, authError = null) }
            try {
                val result = auth.signInWithEmailAndPassword(
                    current.email.trim(),
                    current.password
                ).await()
                val user = result.user ?: error("Authenticated user missing")
                val role = resolveUserRole(user.uid)
                _formState.update { AuthFormState() }
                _sessionState.value = AuthSessionState.Authenticated(
                    uid = user.uid,
                    email = user.email.orEmpty(),
                    role = role
                )
            } catch (ex: Exception) {
                _formState.update {
                    it.copy(isLoading = false, authError = mapFirebaseError(ex))
                }
            }
        }
    }

    fun signUp() {
        val current = _formState.value
        val nameErr = if (current.fullName.trim().length < 2) "Enter your full legal name" else null
        val voterIdErr = if (current.voterId.trim().length < 5) "Enter a valid ID (min 5 chars)" else null
        val emailErr = validateEmail(current.email)
        val passErr = validateStrongPassword(current.password)
        val confirmErr = if (current.confirmPassword != current.password) {
            "Passwords do not match"
        } else null

        if (nameErr != null || voterIdErr != null || emailErr != null || passErr != null || confirmErr != null) {
            _formState.update {
                it.copy(
                    fullNameError = nameErr,
                    voterIdError = voterIdErr,
                    emailError = emailErr,
                    passwordError = passErr,
                    confirmPasswordError = confirmErr
                )
            }
            return
        }

        viewModelScope.launch {
            _formState.update { it.copy(isLoading = true, authError = null) }
            try {
                val result = auth.createUserWithEmailAndPassword(
                    current.email.trim(),
                    current.password
                ).await()
                val user = result.user ?: error("Created user missing")

                // Self-registered accounts always initialize strictly as VOTER + PENDING
                val profilePayload = hashMapOf(
                    "uid" to user.uid,
                    "role" to UserRole.VOTER.name,
                    "fullName" to current.fullName.trim(),
                    "voterIdentifierHash" to sha256Hex(current.voterId.trim().uppercase()),
                    "enrollmentStatus" to "PENDING",
                    "isEligible" to false,
                    "faceTemplateVersion" to 0,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
                firestore.collection("users").document(user.uid).set(profilePayload).await()

                _formState.update { AuthFormState() }
                _sessionState.value = AuthSessionState.Authenticated(
                    uid = user.uid,
                    email = user.email.orEmpty(),
                    role = UserRole.VOTER
                )
            } catch (ex: Exception) {
                _formState.update {
                    it.copy(isLoading = false, authError = mapFirebaseError(ex))
                }
            }
        }
    }

    fun signOut() {
        auth.signOut()
        _formState.value = AuthFormState()
        _sessionState.value = AuthSessionState.Unauthenticated
    }

    private suspend fun resolveUserRole(uid: String): UserRole {
        val tokenResult = auth.currentUser?.getIdToken(false)?.await()
        val claimRole = tokenResult?.claims?.get("role") as? String
        if (claimRole == UserRole.ADMIN.name) return UserRole.ADMIN

        val snapshot = firestore.collection("users").document(uid).get().await()
        return if (snapshot.getString("role") == UserRole.ADMIN.name) {
            UserRole.ADMIN
        } else {
            UserRole.VOTER
        }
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
