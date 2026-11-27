package com.facevote.ui.results

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.EmojiEvents
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.facevote.data.repository.CandidateItem
import com.facevote.data.repository.ElectionStatus
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import kotlinx.coroutines.tasks.await
import kotlin.math.roundToInt

private data class ResultsUiState(
    val isLoading: Boolean = true,
    val title: String = "",
    val status: ElectionStatus = ElectionStatus.CLOSED,
    val totalVotes: Long = 0L,
    val rankedCandidates: List<CandidateItem> = emptyList(),
    val errorMessage: String? = null
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ElectionResultsScreen(
    electionId: String,
    onBack: () -> Unit,
    firestore: FirebaseFirestore = FirebaseFirestore.getInstance()
) {
    var uiState by remember { mutableStateOf(ResultsUiState()) }

    LaunchedEffect(electionId) {
        try {
            val electionDoc = firestore.collection("elections").document(electionId).get().await()
            val statusStr = electionDoc.getString("status") ?: ElectionStatus.DRAFT.name
            val status = runCatching { ElectionStatus.valueOf(statusStr) }
                .getOrDefault(ElectionStatus.DRAFT)

            if (status != ElectionStatus.CLOSED) {
                uiState = ResultsUiState(
                    isLoading = false,
                    title = electionDoc.getString("title").orEmpty(),
                    status = status,
                    errorMessage = "Results are sealed until the Election Officer closes voting."
                )
                return@LaunchedEffect
            }

            val candidatesSnap = electionDoc.reference.collection("candidates")
                .orderBy("voteCount", Query.Direction.DESCENDING)
                .get()
                .await()

            val ranked = candidatesSnap.documents.map { doc ->
                CandidateItem(
                    candidateId = doc.id,
                    name = doc.getString("name").orEmpty(),
                    partyOrSymbol = doc.getString("partyOrSlate").orEmpty(),
                    manifestoBio = doc.getString("manifestoSummary").orEmpty(),
                    photoUrl = doc.getString("photoUrl"),
                    positionOrder = (doc.getLong("positionOrder") ?: 1L).toInt(),
                    voteCount = doc.getLong("voteCount") ?: 0L
                )
            }

            uiState = ResultsUiState(
                isLoading = false,
                title = electionDoc.getString("title").orEmpty(),
                status = status,
                totalVotes = electionDoc.getLong("totalVotes") ?: ranked.sumOf { it.voteCount },
                rankedCandidates = ranked
            )
        } catch (ex: Exception) {
            uiState = ResultsUiState(
                isLoading = false,
                errorMessage = ex.localizedMessage ?: "Failed to load election results."
            )
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Official Election Results", style = MaterialTheme.typography.titleMedium) },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = "Back")
                    }
                }
            )
        }
    ) { paddingValues ->
        if (uiState.isLoading) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(paddingValues),
                contentAlignment = Alignment.Center
            ) {
                CircularProgressIndicator()
            }
            return@Scaffold
        }

        if (uiState.errorMessage != null) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(paddingValues)
                    .padding(24.dp),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = uiState.errorMessage.orEmpty(),
                    color = MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.bodyLarge
                )
            }
            return@Scaffold
        }

        val leader = uiState.rankedCandidates.firstOrNull()
        val isTie = uiState.rankedCandidates.count { it.voteCount == leader?.voteCount } > 1

        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            item {
                Column {
                    Text(
                        text = "CLOSED · ${uiState.totalVotes} Total Ballots",
                        style = MaterialTheme.typography.labelLarge,
                        color = MaterialTheme.colorScheme.primary
                    )
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(uiState.title, style = MaterialTheme.typography.headlineMedium)
                }
            }

            if (leader != null && uiState.totalVotes > 0) {
                item {
                    Surface(
                        color = MaterialTheme.colorScheme.primaryContainer,
                        shape = MaterialTheme.shapes.medium,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(16.dp),
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.EmojiEvents,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onPrimaryContainer
                            )
                            Column {
                                Text(
                                    text = if (isTie) "Result: Tied Leading Candidates" else "Projected Winner: ${leader.name}",
                                    style = MaterialTheme.typography.titleMedium,
                                    color = MaterialTheme.colorScheme.onPrimaryContainer
                                )
                                Text(
                                    text = "${leader.partyOrSymbol} · ${leader.voteCount} votes",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onPrimaryContainer
                                )
                            }
                        }
                    }
                }
            }

            itemsIndexed(uiState.rankedCandidates, key = { _, c -> c.candidateId }) { index, cand ->
                val share = if (uiState.totalVotes > 0) {
                    cand.voteCount.toFloat() / uiState.totalVotes.toFloat()
                } else 0f
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "#${index + 1} ${cand.name}",
                                    style = MaterialTheme.typography.titleMedium
                                )
                                Text(
                                    text = cand.partyOrSymbol,
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.primary
                                )
                            }
                            Text(
                                text = "${cand.voteCount} (${(share * 100).roundToInt()}%)",
                                style = MaterialTheme.typography.labelLarge
                            )
                        }
                        Spacer(modifier = Modifier.height(10.dp))
                        LinearProgressIndicator(
                            progress = { share },
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }
            }
        }
    }
}
