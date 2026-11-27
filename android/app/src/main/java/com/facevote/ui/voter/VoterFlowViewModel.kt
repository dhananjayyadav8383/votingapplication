package com.facevote.ui.voter

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.facevote.biometric.CosineSimilarityMatcher
import com.facevote.biometric.FaceEmbeddingExtractor
import com.facevote.biometric.FaceQualityReport
import com.facevote.biometric.LivenessChallengeTracker
import com.facevote.biometric.LivenessPhase
import com.facevote.biometric.LivenessPromptType
import com.facevote.biometric.LivenessState
import com.facevote.data.repository.BallotReceiptResult
import com.facevote.data.repository.CandidateItem
import com.facevote.data.repository.VoterBallotRepository
import com.facevote.data.repository.VoterElectionCardItem
import com.google.firebase.auth.FirebaseAuth
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

import com.google.firebase.firestore.FirebaseFirestoreException

data class VoterHomeUiState(
    val isFaceEnrolled: Boolean = false,
    val activeElections: List<VoterElectionCardItem> = emptyList(),
    val isLoading: Boolean = true,
    val errorMessage: String? = null
)

sealed interface VerificationGateOutcome {
    data object Idle : VerificationGateOutcome
    data object CheckingEligibility : VerificationGateOutcome
    data object AlreadyVoted : VerificationGateOutcome
    data object ComparingEmbedding : VerificationGateOutcome
    data class Verified(val similarityScore: Float) : VerificationGateOutcome
    data class Rejected(val similarityScore: Float?, val reason: String) : VerificationGateOutcome
    data class LockedOut(val attempts: Int) : VerificationGateOutcome
}

data class FaceVerificationUiState(
    val electionId: String = "",
    val quality: FaceQualityReport = FaceQualityReport(),
    val liveness: LivenessState = LivenessState(),
    val threshold: Float = CosineSimilarityMatcher.DEFAULT_THRESHOLD,
    val lastSimilarityScore: Float? = null,
    val failedAttempts: Int = 0,
    val maxAttempts: Int = 3,
    val outcome: VerificationGateOutcome = VerificationGateOutcome.Idle
)

data class BallotCastingUiState(
    val electionId: String = "",
    val candidates: List<CandidateItem> = emptyList(),
    val selectedCandidateId: String? = null,
    val showConfirmDialog: Boolean = false,
    val isLoadingCandidates: Boolean = false,
    val isSubmitting: Boolean = false,
    val isNetworkRecoverableError: Boolean = false,
    val receipt: BallotReceiptResult? = null,
    val errorMessage: String? = null
)

class VoterFlowViewModel(
    private val embeddingExtractor: FaceEmbeddingExtractor,
    private val repository: VoterBallotRepository = VoterBallotRepository(),
    private val auth: FirebaseAuth = FirebaseAuth.getInstance()
) : ViewModel() {

    val extractor: FaceEmbeddingExtractor
        get() = embeddingExtractor

    private val _homeState = MutableStateFlow(VoterHomeUiState())
    val homeState: StateFlow<VoterHomeUiState> = _homeState.asStateFlow()

    private val _verificationState = MutableStateFlow(FaceVerificationUiState())
    val verificationState: StateFlow<FaceVerificationUiState> = _verificationState.asStateFlow()

    private val _ballotState = MutableStateFlow(BallotCastingUiState())
    val ballotState: StateFlow<BallotCastingUiState> = _ballotState.asStateFlow()

    val livenessTracker = LivenessChallengeTracker(LivenessPromptType.BLINK_BOTH_EYES)
    private var verifiedElectionId: String? = null
    private var verifiedSimilarityScore: Float = 0f

    init {
        observeVoterHome()
    }

    private fun observeVoterHome() {
        val uid = auth.currentUser?.uid ?: return
        viewModelScope.launch {
            combine(
                repository.observeVoterFaceEnrolled(uid),
                repository.observeActiveElections(uid)
            ) { enrolled, elections ->
                VoterHomeUiState(
                    isFaceEnrolled = enrolled,
                    activeElections = elections,
                    isLoading = false
                )
            }.collect { _homeState.value = it }
        }
    }

    fun startVerificationGate(
        electionId: String,
        threshold: Float = CosineSimilarityMatcher.DEFAULT_THRESHOLD
    ) {
        val uid = auth.currentUser?.uid ?: return
        verifiedElectionId = null
        verifiedSimilarityScore = 0f

        _verificationState.value = FaceVerificationUiState(
            electionId = electionId,
            liveness = livenessTracker.reset(),
            threshold = threshold,
            outcome = VerificationGateOutcome.CheckingEligibility
        )

        viewModelScope.launch {
            try {
                val alreadyVoted = repository.hasAlreadyVoted(electionId, uid)
                _verificationState.update {
                    it.copy(
                        outcome = if (alreadyVoted) {
                            VerificationGateOutcome.AlreadyVoted
                        } else {
                            VerificationGateOutcome.Idle
                        }
                    )
                }
            } catch (ex: Exception) {
                _verificationState.update {
                    it.copy(
                        outcome = VerificationGateOutcome.Rejected(
                            similarityScore = null,
                            reason = ex.localizedMessage ?: "Failed to check voter eligibility."
                        )
                    )
                }
            }
        }
    }

    fun onLiveQualityReport(report: FaceQualityReport) {
        val currentOutcome = _verificationState.value.outcome
        if (currentOutcome is VerificationGateOutcome.ComparingEmbedding ||
            currentOutcome is VerificationGateOutcome.Verified ||
            currentOutcome is VerificationGateOutcome.AlreadyVoted ||
            currentOutcome is VerificationGateOutcome.LockedOut
        ) return

        _verificationState.update { it.copy(quality = report) }
    }

    fun updateThreshold(threshold: Float) {
        _verificationState.update {
            it.copy(threshold = threshold.coerceIn(0.70f, 0.95f))
        }
    }

    fun onLiveLivenessUpdate(liveness: LivenessState) {
        val currentOutcome = _verificationState.value.outcome
        if (currentOutcome is VerificationGateOutcome.ComparingEmbedding ||
            currentOutcome is VerificationGateOutcome.Verified ||
            currentOutcome is VerificationGateOutcome.AlreadyVoted ||
            currentOutcome is VerificationGateOutcome.LockedOut
        ) return

        _verificationState.update { it.copy(liveness = liveness) }
    }

    fun verifyLiveEmbeddingAndUnlockBallot(liveEmbedding: FloatArray) {
        val state = _verificationState.value
        val uid = auth.currentUser?.uid
        val canEvaluate = uid != null &&
            state.liveness.phase == LivenessPhase.PASSED &&
            state.outcome !is VerificationGateOutcome.ComparingEmbedding &&
            state.outcome !is VerificationGateOutcome.Verified &&
            state.outcome !is VerificationGateOutcome.AlreadyVoted &&
            state.outcome !is VerificationGateOutcome.LockedOut

        if (!canEvaluate) {
            liveEmbedding.fill(0f)
            return
        }

        viewModelScope.launch {
            _verificationState.update { it.copy(outcome = VerificationGateOutcome.ComparingEmbedding) }
            var storedTemplate: FloatArray? = null
            try {
                storedTemplate = repository.loadDecryptedFaceTemplate(uid!!)
                val (matched, score) = CosineSimilarityMatcher.isMatch(
                    liveEmbedding = liveEmbedding,
                    storedEmbedding = storedTemplate,
                    threshold = state.threshold
                )

                if (matched) {
                    verifiedElectionId = state.electionId
                    verifiedSimilarityScore = score
                    _verificationState.update {
                        it.copy(
                            failedAttempts = 0,
                            lastSimilarityScore = score,
                            outcome = VerificationGateOutcome.Verified(score)
                        )
                    }
                } else {
                    val nextAttempts = state.failedAttempts + 1
                    _verificationState.update {
                        it.copy(
                            failedAttempts = nextAttempts,
                            lastSimilarityScore = score,
                            liveness = livenessTracker.reset(),
                            outcome = if (nextAttempts >= state.maxAttempts) {
                                VerificationGateOutcome.LockedOut(nextAttempts)
                            } else {
                                VerificationGateOutcome.Rejected(
                                    similarityScore = score,
                                    reason = "Face mismatch (attempt $nextAttempts/${state.maxAttempts}, score ${"%.2f".format(score)} < ${"%.2f".format(state.threshold)})."
                                )
                            }
                        )
                    }
                }
            } catch (ex: Exception) {
                _verificationState.update {
                    it.copy(
                        outcome = VerificationGateOutcome.Rejected(
                            similarityScore = null,
                            reason = ex.localizedMessage ?: "Biometric verification error."
                        )
                    )
                }
            } finally {
                storedTemplate?.fill(0f)
                liveEmbedding.fill(0f)
            }
        }
    }

    fun clearBallotState() {
        verifiedElectionId = null
        _ballotState.value = BallotCastingUiState()
    }

    fun loadBallotForVerifiedElection(electionId: String) {
        val uid = auth.currentUser?.uid
        if (uid == null || verifiedElectionId != electionId) {
            _ballotState.value = BallotCastingUiState(
                electionId = electionId,
                errorMessage = "Biometric verification required before opening ballot."
            )
            return
        }

        viewModelScope.launch {
            _ballotState.value = BallotCastingUiState(
                electionId = electionId,
                isLoadingCandidates = true
            )
            try {
                if (repository.hasAlreadyVoted(electionId, uid)) {
                    verifiedElectionId = null
                    _ballotState.update {
                        it.copy(
                            isLoadingCandidates = false,
                            errorMessage = "You have already voted in this election. View your saved receipt from the dashboard."
                        )
                    }
                    return@launch
                }
                val candidates = repository.fetchCandidates(electionId)
                _ballotState.update {
                    it.copy(candidates = candidates, isLoadingCandidates = false)
                }
            } catch (ex: Exception) {
                _ballotState.update {
                    it.copy(
                        isLoadingCandidates = false,
                        errorMessage = ex.localizedMessage ?: "Failed to load ballot."
                    )
                }
            }
        }
    }

    fun selectCandidate(candidateId: String) {
        _ballotState.update { it.copy(selectedCandidateId = candidateId, errorMessage = null) }
    }

    fun setConfirmDialogVisible(visible: Boolean) {
        _ballotState.update { it.copy(showConfirmDialog = visible) }
    }

    fun submitConfirmedBallot() {
        val uid = auth.currentUser?.uid ?: return
        val current = _ballotState.value
        val candidateId = current.selectedCandidateId ?: return
        if (verifiedElectionId != current.electionId) return

        viewModelScope.launch {
            _ballotState.update {
                it.copy(showConfirmDialog = false, isSubmitting = true, errorMessage = null)
            }
            try {
                val receipt = repository.castBallotAtomically(
                    electionId = current.electionId,
                    candidateId = candidateId,
                    uid = uid,
                    similarityScore = verifiedSimilarityScore
                )
                // Invalidate local verification unlock immediately after ballot cast
                verifiedElectionId = null
                _ballotState.update { it.copy(isSubmitting = false, receipt = receipt) }
            } catch (ex: Exception) {
                val isNetworkDrop = (ex as? FirebaseFirestoreException)?.code in setOf(
                    FirebaseFirestoreException.Code.UNAVAILABLE,
                    FirebaseFirestoreException.Code.DEADLINE_EXCEEDED
                )
                _ballotState.update {
                    it.copy(
                        isSubmitting = false,
                        isNetworkRecoverableError = isNetworkDrop,
                        errorMessage = if (isNetworkDrop) {
                            "Connection lost during submission. Your selection is preserved—tap Retry when back online."
                        } else {
                            ex.localizedMessage ?: "Failed to commit ballot."
                        }
                    )
                }
            }
        }
    }

}
