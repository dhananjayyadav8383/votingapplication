package com.facevote.ui.voter

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Logout
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.facevote.data.repository.BallotReceiptResult
import com.facevote.ui.AppDestinationState
import com.facevote.ui.AppViewModel
import com.facevote.ui.components.CivicElectionBadge
import com.facevote.ui.components.CivicElectionCard
import com.facevote.ui.components.DemoDiagnosticsSheet

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun VoterHomeScreen(
    voterEmail: String,
    appViewModel: AppViewModel,
    onNavigateToEnrollment: () -> Unit,
    onStartVoteVerification: (electionId: String) -> Unit,
    onOpenSavedReceipt: (BallotReceiptResult) -> Unit,
    onSignOut: () -> Unit
) {
    val appState by appViewModel.appState.collectAsStateWithLifecycle()
    val isFaceEnrolled = appState.destination is AppDestinationState.VoterDashboard
    var showDiagnosticsDrawer by remember { mutableStateOf(false) }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text("Voter Ballots", style = MaterialTheme.typography.titleMedium)
                        Text(voterEmail, style = MaterialTheme.typography.bodyMedium)
                    }
                },
                actions = {
                    IconButton(onClick = { showDiagnosticsDrawer = true }) {
                        Icon(Icons.Outlined.Tune, contentDescription = "Demo & Diagnostics")
                    }
                    IconButton(onClick = onSignOut) {
                        Icon(Icons.Outlined.Logout, contentDescription = "Sign out")
                    }
                }
            )
        }
    ) { paddingValues ->
        if (appState.isSyncingElections) {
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

        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            if (!isFaceEnrolled) {
                item {
                    Surface(
                        color = MaterialTheme.colorScheme.primaryContainer,
                        shape = MaterialTheme.shapes.medium,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            Text(
                                text = "Face Enrollment Required",
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onPrimaryContainer
                            )
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(
                                text = "Enroll your encrypted facial template before verifying your identity to cast a ballot.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onPrimaryContainer
                            )
                            Spacer(modifier = Modifier.height(12.dp))
                            Button(onClick = onNavigateToEnrollment) {
                                Text("Enroll Face Template")
                            }
                        }
                    }
                }
            }

            item {
                Text(
                    text = "Active Elections (${appState.activeElections.size})",
                    style = MaterialTheme.typography.titleMedium
                )
            }

            if (appState.activeElections.isEmpty()) {
                item {
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.padding(20.dp)) {
                            Text(
                                text = "No active elections right now",
                                style = MaterialTheme.typography.titleMedium
                            )
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(
                                text = "Active elections published by an Election Officer will appear here automatically.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
            } else {
                items(appState.activeElections, key = { it.electionId }) { election ->
                    val savedReceipt = appState.votedReceiptsByElection[election.electionId]
                    val hasVoted = election.hasVoted || savedReceipt != null

                    CivicElectionCard(
                        title = election.title,
                        description = election.description,
                        badge = CivicElectionBadge.ACTIVE,
                        endAtEpochMillis = election.endAtEpochMillis,
                        votesCast = election.totalVotes,
                        eligibleVoters = election.eligibleVoterCount,
                        hasVoted = hasVoted,
                        actionLabel = when {
                            hasVoted -> "Voted · View Receipt (${election.receiptCode.orEmpty()})"
                            isFaceEnrolled -> "Verify Face & Vote"
                            else -> "Complete Face Enrollment to Vote"
                        },
                        actionEnabled = true,
                        onActionClick = {
                            if (hasVoted) {
                                val receipt = savedReceipt ?: BallotReceiptResult(
                                    electionId = election.electionId,
                                    electionTitle = election.title,
                                    receiptCode = election.receiptCode.orEmpty(),
                                    castAtIso = election.castAtIso.orEmpty()
                                )
                                onOpenSavedReceipt(receipt)
                            } else if (isFaceEnrolled) {
                                onStartVoteVerification(election.electionId)
                            } else {
                                onNavigateToEnrollment()
                            }
                        }
                    )
                }
            }
        }
    }

    if (showDiagnosticsDrawer) {
        DemoDiagnosticsSheet(
            isDebugHudEnabled = appState.isDebugHudEnabled,
            similarityThreshold = appState.similarityThreshold,
            isAdminUser = false,
            isBusy = appState.isRunningDemoReset,
            statusMessage = appState.demoStatusMessage,
            onToggleDebugHud = appViewModel::toggleDebugHud,
            onThresholdChange = appViewModel::setSimilarityThreshold,
            onResetMyVote = appViewModel::resetMyVotesForDemo,
            onResetFaceEnrollment = {
                showDiagnosticsDrawer = false
                appViewModel.resetMyFaceEnrollmentForDemo()
            },
            onDismiss = {
                appViewModel.clearDemoStatus()
                showDiagnosticsDrawer = false
            }
        )
    }
}
