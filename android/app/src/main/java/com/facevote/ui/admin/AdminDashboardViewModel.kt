package com.facevote.ui.admin

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.facevote.data.repository.AdminElectionRepository
import com.facevote.data.repository.CandidateItem
import com.facevote.data.repository.ElectionItem
import com.facevote.data.repository.ElectionStatus
import com.google.firebase.Timestamp
import com.google.firebase.auth.FirebaseAuth
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.util.Date

data class AdminDashboardUiState(
    val elections: List<ElectionItem> = emptyList(),
    val selectedElectionId: String? = null,
    val candidates: List<CandidateItem> = emptyList(),
    val eligibleVoterCount: Int = 0,
    val isLoading: Boolean = true,
    val isMutating: Boolean = false,
    val errorMessage: String? = null,
    val statusMessage: String? = null
) {
    val selectedElection: ElectionItem?
        get() = elections.firstOrNull { it.electionId == selectedElectionId } ?: elections.firstOrNull()

    val turnoutFraction: Float
        get() {
            val election = selectedElection ?: return 0f
            if (eligibleVoterCount <= 0) return 0f
            return (election.totalVotes.toFloat() / eligibleVoterCount.toFloat()).coerceIn(0f, 1f)
        }
}

@OptIn(ExperimentalCoroutinesApi::class)
class AdminDashboardViewModel(
    private val repository: AdminElectionRepository = AdminElectionRepository(),
    private val auth: FirebaseAuth = FirebaseAuth.getInstance()
) : ViewModel() {

    private val _selectedElectionId = MutableStateFlow<String?>(null)
    private val _mutationState = MutableStateFlow(MutationStatus())

    private val _uiState = MutableStateFlow(AdminDashboardUiState())
    val uiState: StateFlow<AdminDashboardUiState> = _uiState.asStateFlow()

    private data class MutationStatus(
        val isMutating: Boolean = false,
        val error: String? = null,
        val status: String? = null
    )

    init {
        observeDashboardStreams()
    }

    private fun observeDashboardStreams() {
        viewModelScope.launch {
            val electionsFlow = repository.observeElections()
            val selectedCandidatesFlow = combine(electionsFlow, _selectedElectionId) { list, chosen ->
                chosen?.takeIf { id -> list.any { it.electionId == id } }
                    ?: list.firstOrNull()?.electionId
            }.flatMapLatest { activeId ->
                if (activeId == null) flowOf(emptyList()) else repository.observeCandidates(activeId)
            }

            combine(
                electionsFlow,
                _selectedElectionId,
                selectedCandidatesFlow,
                repository.observeEligibleVoterCount(),
                _mutationState
            ) { elections, chosenId, candidates, eligibleCount, mutation ->
                val resolvedId = chosenId?.takeIf { id -> elections.any { it.electionId == id } }
                    ?: elections.firstOrNull()?.electionId

                AdminDashboardUiState(
                    elections = elections,
                    selectedElectionId = resolvedId,
                    candidates = candidates,
                    eligibleVoterCount = eligibleCount,
                    isLoading = false,
                    isMutating = mutation.isMutating,
                    errorMessage = mutation.error,
                    statusMessage = mutation.status
                )
            }
                .catch { ex ->
                    _uiState.update {
                        it.copy(
                            isLoading = false,
                            errorMessage = ex.localizedMessage ?: "Failed to sync Firestore listeners."
                        )
                    }
                }
                .collect { nextState ->
                    _uiState.value = nextState
                }
        }
    }

    fun selectElection(electionId: String) {
        _selectedElectionId.value = electionId
        clearBanner()
    }

    fun createElection(
        title: String,
        description: String,
        durationHours: Long
    ) {
        val adminUid = auth.currentUser?.uid ?: "admin"
        val nowMillis = System.currentTimeMillis()
        val startAt = Timestamp(Date(nowMillis))
        val endAt = Timestamp(Date(nowMillis + durationHours * 3_600_000L))

        runMutation("Election created in DRAFT state.") {
            val createdId = repository.createElection(
                title = title,
                description = description,
                startAt = startAt,
                endAt = endAt,
                adminUid = adminUid
            )
            _selectedElectionId.value = createdId
        }
    }

    fun saveCandidate(
        candidateId: String?,
        name: String,
        partyOrSymbol: String,
        manifestoBio: String,
        photoUrl: String?
    ) {
        val election = _uiState.value.selectedElection ?: return
        val nextOrder = _uiState.value.candidates.size + 1
        runMutation("Candidate roster updated.") {
            repository.upsertCandidate(
                electionId = election.electionId,
                candidateId = candidateId,
                name = name,
                partyOrSymbol = partyOrSymbol,
                manifestoBio = manifestoBio,
                photoUrl = photoUrl,
                positionOrder = nextOrder
            )
        }
    }

    fun removeCandidate(candidateId: String) {
        val election = _uiState.value.selectedElection ?: return
        runMutation("Candidate removed from ballot.") {
            repository.removeCandidate(election.electionId, candidateId)
        }
    }

    fun toggleElectionStatus(targetStatus: ElectionStatus) {
        val election = _uiState.value.selectedElection ?: return
        val candidateCount = _uiState.value.candidates.size
        runMutation("Election moved to ${targetStatus.name}.") {
            repository.transitionElectionStatus(
                electionId = election.electionId,
                currentStatus = election.status,
                targetStatus = targetStatus,
                candidateCount = candidateCount
            )
        }
    }

    fun seedSampleElection() {
        val adminUid = auth.currentUser?.uid ?: "admin"
        runMutation("Seeded 'Student Council General Election 2026' with 4 candidates.") {
            val seededId = repository.seedSampleElection(adminUid)
            _selectedElectionId.value = seededId
        }
    }

    fun clearBanner() {
        _mutationState.update { it.copy(error = null, status = null) }
    }

    private fun runMutation(successMessage: String, block: suspend () -> Unit) {
        viewModelScope.launch {
            _mutationState.value = MutationStatus(isMutating = true)
            try {
                block()
                _mutationState.value = MutationStatus(status = successMessage)
            } catch (ex: Exception) {
                _mutationState.value = MutationStatus(
                    error = ex.localizedMessage ?: "Firestore operation failed."
                )
            }
        }
    }
}
