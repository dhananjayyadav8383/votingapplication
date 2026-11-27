package com.facevote.ui.voter

import androidx.compose.foundation.BorderStroke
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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.facevote.ui.components.TactileCandidateCard

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BallotCastingScreen(
    electionId: String,
    viewModel: VoterFlowViewModel,
    onBallotCast: (com.facevote.data.repository.BallotReceiptResult) -> Unit,
    onDone: () -> Unit
) {
    val uiState by viewModel.ballotState.collectAsStateWithLifecycle()

    LaunchedEffect(electionId) {
        viewModel.loadBallotForVerifiedElection(electionId)
    }

    LaunchedEffect(uiState.receipt) {
        val receipt = uiState.receipt
        if (receipt != null) {
            viewModel.clearBallotState()
            onBallotCast(receipt)
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Official Ballot", style = MaterialTheme.typography.titleMedium) }
            )
        }
    ) { paddingValues ->

        if (uiState.isLoadingCandidates) {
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

        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
        ) {
            LazyColumn(
                modifier = Modifier.weight(1f),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                if (uiState.errorMessage != null) {
                    item {
                        Surface(
                            color = MaterialTheme.colorScheme.errorContainer,
                            shape = MaterialTheme.shapes.small,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.padding(12.dp)) {
                                Text(
                                    text = uiState.errorMessage.orEmpty(),
                                    color = MaterialTheme.colorScheme.onErrorContainer,
                                    style = MaterialTheme.typography.bodyMedium
                                )
                                if (uiState.isNetworkRecoverableError) {
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Button(onClick = viewModel::submitConfirmedBallot) {
                                        Text("Retry Submission")
                                    }
                                }
                            }
                        }
                    }
                }

                items(uiState.candidates, key = { it.candidateId }) { candidate ->
                    val selected = candidate.candidateId == uiState.selectedCandidateId
                    TactileCandidateCard(
                        name = candidate.name,
                        partyOrSymbol = candidate.partyOrSymbol,
                        manifesto = candidate.manifestoBio,
                        selected = selected,
                        onSelect = { viewModel.selectCandidate(candidate.candidateId) }
                    )
                }
            }

            Surface(modifier = Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier.padding(16.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    OutlinedButton(
                        onClick = onDone,
                        enabled = !uiState.isSubmitting,
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Cancel")
                    }
                    Button(
                        onClick = { viewModel.setConfirmDialogVisible(true) },
                        enabled = uiState.selectedCandidateId != null && !uiState.isSubmitting,
                        modifier = Modifier.weight(2f)
                    ) {
                        if (uiState.isSubmitting) {
                            CircularProgressIndicator(
                                strokeWidth = 2.dp,
                                color = MaterialTheme.colorScheme.onPrimary,
                                modifier = Modifier.size(18.dp)
                            )
                        } else {
                            Text("Review & Cast Ballot")
                        }
                    }
                }
            }
        }
    }

    if (uiState.showConfirmDialog) {
        val chosen = uiState.candidates.firstOrNull { it.candidateId == uiState.selectedCandidateId }
        AlertDialog(
            onDismissRequest = { viewModel.setConfirmDialogVisible(false) },
            title = { Text("Confirm Ballot Submission") },
            text = {
                Text(
                    "You selected ${chosen?.name.orEmpty()} (${chosen?.partyOrSymbol.orEmpty()}). Once submitted, your vote is final and cannot be changed."
                )
            },
            confirmButton = {
                Button(onClick = viewModel::submitConfirmedBallot) {
                    Text("Confirm & Submit")
                }
            },
            dismissButton = {
                TextButton(onClick = { viewModel.setConfirmDialogVisible(false) }) {
                    Text("Back")
                }
            }
        )
    }
}
