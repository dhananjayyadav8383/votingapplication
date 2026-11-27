package com.facevote.ui.admin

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
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.Logout
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.lifecycle.viewmodel.compose.viewModel
import com.facevote.data.repository.CandidateItem
import com.facevote.data.repository.ElectionStatus
import com.facevote.ui.AppViewModel
import com.facevote.ui.components.DemoDiagnosticsSheet
import kotlin.math.roundToInt

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AdminDashboardScreen(
    adminEmail: String,
    onSignOut: () -> Unit,
    appViewModel: AppViewModel? = null,
    viewModel: AdminDashboardViewModel = viewModel()
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val appState = appViewModel?.appState?.collectAsStateWithLifecycle()?.value
    var showCreateElectionDialog by remember { mutableStateOf(false) }
    var editingCandidate by remember { mutableStateOf<CandidateItem?>(null) }
    var showAddCandidateDialog by remember { mutableStateOf(false) }
    var showDiagnosticsDrawer by remember { mutableStateOf(false) }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text("Election Officer Console", style = MaterialTheme.typography.titleMedium)
                        Text(adminEmail, style = MaterialTheme.typography.bodyMedium)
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
        },
        floatingActionButton = {
            FloatingActionButton(onClick = { showCreateElectionDialog = true }) {
                Icon(Icons.Outlined.Add, contentDescription = "Create election")
            }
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

        val selectedElection = uiState.selectedElection

        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            if (uiState.errorMessage != null) {
                item {
                    Surface(
                        color = MaterialTheme.colorScheme.errorContainer,
                        shape = MaterialTheme.shapes.small,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            text = uiState.errorMessage.orEmpty(),
                            color = MaterialTheme.colorScheme.onErrorContainer,
                            style = MaterialTheme.typography.bodyMedium,
                            modifier = Modifier.padding(12.dp)
                        )
                    }
                }
            }

            if (uiState.elections.isNotEmpty()) {
                item {
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(uiState.elections, key = { it.electionId }) { election ->
                            FilterChip(
                                selected = election.electionId == selectedElection?.electionId,
                                onClick = { viewModel.selectElection(election.electionId) },
                                label = { Text("${election.title} (${election.status.name})") }
                            )
                        }
                    }
                }
            }

            if (selectedElection == null) {
                item {
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.padding(20.dp)) {
                            Text("No elections created yet", style = MaterialTheme.typography.titleMedium)
                            Spacer(modifier = Modifier.height(6.dp))
                            Text(
                                "Tap + to create a DRAFT election, or seed a ready-to-vote sample election for live demos.",
                                style = MaterialTheme.typography.bodyMedium
                            )
                            Spacer(modifier = Modifier.height(14.dp))
                            Button(
                                onClick = viewModel::seedSampleElection,
                                enabled = !uiState.isMutating
                            ) {
                                Text("Seed Sample Election")
                            }
                        }
                    }
                }
            } else {
                item {
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            Text(
                                text = "Lifecycle: ${selectedElection.status.name}",
                                style = MaterialTheme.typography.labelLarge,
                                color = MaterialTheme.colorScheme.primary
                            )
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(selectedElection.title, style = MaterialTheme.typography.headlineMedium)
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(selectedElection.description, style = MaterialTheme.typography.bodyMedium)
                            Spacer(modifier = Modifier.height(14.dp))

                            // Live Turnout Snapshot Bar
                            val pct = (uiState.turnoutFraction * 100f).roundToInt()
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(
                                    text = "Votes Cast: ${selectedElection.totalVotes}",
                                    style = MaterialTheme.typography.labelLarge
                                )
                                Text(
                                    text = "Turnout: $pct% (${uiState.eligibleVoterCount} eligible)",
                                    style = MaterialTheme.typography.labelLarge
                                )
                            }
                            Spacer(modifier = Modifier.height(6.dp))
                            LinearProgressIndicator(
                                progress = { uiState.turnoutFraction },
                                modifier = Modifier.fillMaxWidth()
                            )

                            Spacer(modifier = Modifier.height(16.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                if (selectedElection.status == ElectionStatus.DRAFT) {
                                    Button(
                                        onClick = { viewModel.toggleElectionStatus(ElectionStatus.ACTIVE) },
                                        enabled = !uiState.isMutating && uiState.candidates.size >= 2
                                    ) {
                                        Text("Start Election")
                                    }
                                    OutlinedButton(
                                        onClick = { showAddCandidateDialog = true },
                                        enabled = !uiState.isMutating
                                    ) {
                                        Text("Add Candidate")
                                    }
                                } else if (selectedElection.status == ElectionStatus.ACTIVE) {
                                    Button(
                                        onClick = { viewModel.toggleElectionStatus(ElectionStatus.CLOSED) },
                                        enabled = !uiState.isMutating
                                    ) {
                                        Text("Close Election")
                                    }
                                }
                                OutlinedButton(
                                    onClick = viewModel::seedSampleElection,
                                    enabled = !uiState.isMutating
                                ) {
                                    Text("Seed Sample Election")
                                }
                            }
                        }
                    }
                }

                item {
                    Text(
                        text = "Candidates & Live Tally (${uiState.candidates.size})",
                        style = MaterialTheme.typography.titleMedium
                    )
                }

                items(uiState.candidates, key = { it.candidateId }) { candidate ->
                    val share = if (selectedElection.totalVotes > 0) {
                        candidate.voteCount.toFloat() / selectedElection.totalVotes.toFloat()
                    } else 0f

                    Card(modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(candidate.name, style = MaterialTheme.typography.titleMedium)
                                    Text(
                                        candidate.partyOrSymbol,
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = MaterialTheme.colorScheme.primary
                                    )
                                }
                                if (selectedElection.status == ElectionStatus.DRAFT) {
                                    Row {
                                        IconButton(onClick = { editingCandidate = candidate }) {
                                            Icon(Icons.Outlined.Edit, contentDescription = "Edit candidate")
                                        }
                                        IconButton(onClick = { viewModel.removeCandidate(candidate.candidateId) }) {
                                            Icon(Icons.Outlined.Delete, contentDescription = "Remove candidate")
                                        }
                                    }
                                } else {
                                    Text(
                                        text = "${candidate.voteCount} votes (${(share * 100).roundToInt()}%)",
                                        style = MaterialTheme.typography.labelLarge
                                    )
                                }
                            }
                            if (candidate.manifestoBio.isNotBlank()) {
                                Spacer(modifier = Modifier.height(6.dp))
                                Text(candidate.manifestoBio, style = MaterialTheme.typography.bodyMedium)
                            }
                            if (selectedElection.status != ElectionStatus.DRAFT) {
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
    }

    if (showCreateElectionDialog) {
        CreateElectionDialog(
            onDismiss = { showCreateElectionDialog = false },
            onCreate = { title, desc, hours ->
                viewModel.createElection(title, desc, hours)
                showCreateElectionDialog = false
            }
        )
    }

    if (showAddCandidateDialog || editingCandidate != null) {
        CandidateEditorDialog(
            existing = editingCandidate,
            onDismiss = {
                showAddCandidateDialog = false
                editingCandidate = null
            },
            onSave = { name, party, bio, photoUrl ->
                viewModel.saveCandidate(
                    candidateId = editingCandidate?.candidateId,
                    name = name,
                    partyOrSymbol = party,
                    manifestoBio = bio,
                    photoUrl = photoUrl
                )
                showAddCandidateDialog = false
                editingCandidate = null
            }
        )
    }

    if (showDiagnosticsDrawer) {
        DemoDiagnosticsSheet(
            isDebugHudEnabled = appState?.isDebugHudEnabled ?: false,
            similarityThreshold = appState?.similarityThreshold ?: 0.78f,
            isAdminUser = true,
            isBusy = uiState.isMutating || (appState?.isRunningDemoReset == true),
            statusMessage = uiState.statusMessage ?: appState?.demoStatusMessage,
            onToggleDebugHud = { appViewModel?.toggleDebugHud(it) },
            onThresholdChange = { appViewModel?.setSimilarityThreshold(it) },
            onSeedSampleElection = {
                viewModel.seedSampleElection()
                showDiagnosticsDrawer = false
            },
            onResetMyVote = { appViewModel?.resetMyVotesForDemo() },
            onResetFaceEnrollment = { appViewModel?.resetMyFaceEnrollmentForDemo() },
            onDismiss = {
                appViewModel?.clearDemoStatus()
                showDiagnosticsDrawer = false
            }
        )
    }
}

@Composable
private fun CreateElectionDialog(
    onDismiss: () -> Unit,
    onCreate: (title: String, description: String, durationHours: Long) -> Unit
) {
    var title by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }
    var hoursText by remember { mutableStateOf("24") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Create Election (DRAFT)") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Election title") },
                    singleLine = true
                )
                OutlinedTextField(
                    value = description,
                    onValueChange = { description = it },
                    label = { Text("Description") }
                )
                OutlinedTextField(
                    value = hoursText,
                    onValueChange = { hoursText = it.filter { ch -> ch.isDigit() } },
                    label = { Text("Duration (hours)") },
                    singleLine = true
                )
            }
        },
        confirmButton = {
            Button(
                onClick = { onCreate(title, description, hoursText.toLongOrNull()?.coerceAtLeast(1) ?: 24L) },
                enabled = title.trim().length >= 4
            ) {
                Text("Create")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}

@Composable
private fun CandidateEditorDialog(
    existing: CandidateItem?,
    onDismiss: () -> Unit,
    onSave: (name: String, party: String, bio: String, photoUrl: String?) -> Unit
) {
    var name by remember { mutableStateOf(existing?.name.orEmpty()) }
    var party by remember { mutableStateOf(existing?.partyOrSymbol.orEmpty()) }
    var bio by remember { mutableStateOf(existing?.manifestoBio.orEmpty()) }
    var photoUrl by remember { mutableStateOf(existing?.photoUrl.orEmpty()) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (existing == null) "Add Candidate" else "Edit Candidate") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Candidate name") },
                    singleLine = true
                )
                OutlinedTextField(
                    value = party,
                    onValueChange = { party = it },
                    label = { Text("Party / Symbol") },
                    singleLine = true
                )
                OutlinedTextField(
                    value = bio,
                    onValueChange = { bio = it },
                    label = { Text("Manifesto / Bio") }
                )
                OutlinedTextField(
                    value = photoUrl,
                    onValueChange = { photoUrl = it },
                    label = { Text("Optional photo URL") },
                    singleLine = true
                )
            }
        },
        confirmButton = {
            Button(
                onClick = { onSave(name, party, bio, photoUrl.ifBlank { null }) },
                enabled = name.trim().length >= 2 && party.trim().isNotEmpty()
            ) {
                Text("Save")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}
