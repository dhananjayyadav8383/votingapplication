package com.facevote.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Slider
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

/**
 * Toggleable Demo & Diagnostics Drawer for live presentations and room-lighting calibration.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DemoDiagnosticsSheet(
    isDebugHudEnabled: Boolean,
    similarityThreshold: Float,
    isAdminUser: Boolean,
    isBusy: Boolean,
    statusMessage: String?,
    onToggleDebugHud: (Boolean) -> Unit,
    onThresholdChange: (Float) -> Unit,
    onSeedSampleElection: (() -> Unit)? = null,
    onResetMyVote: () -> Unit,
    onResetFaceEnrollment: () -> Unit,
    onDismiss: () -> Unit
) {
    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Text(
                text = "Demo & Diagnostics Drawer",
                style = MaterialTheme.typography.titleLarge
            )
            Text(
                text = "Presentation controls for calibrating face verification in any room and resetting demo state.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )

            HorizontalDivider()

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Biometric Debug HUD", style = MaterialTheme.typography.titleSmall)
                    Text(
                        "Show live cosine score, Euler angles & eye probabilities on Verification Gate",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                Switch(
                    checked = isDebugHudEnabled,
                    onCheckedChange = onToggleDebugHud
                )
            }

            Column {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("Similarity Threshold", style = MaterialTheme.typography.titleSmall)
                    Text(
                        text = "%.2f".format(similarityThreshold),
                        style = MaterialTheme.typography.labelLarge,
                        color = MaterialTheme.colorScheme.primary
                    )
                }
                Slider(
                    value = similarityThreshold.coerceIn(0.70f, 0.95f),
                    onValueChange = onThresholdChange,
                    valueRange = 0.70f..0.95f
                )
            }

            if (isAdminUser && onSeedSampleElection != null) {
                HorizontalDivider()
                Button(
                    onClick = onSeedSampleElection,
                    enabled = !isBusy,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Seed Sample Election (Student Council 2026)")
                }
            }

            HorizontalDivider()

            Text("Developer Demo Reset", style = MaterialTheme.typography.titleSmall)
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedButton(
                    onClick = onResetMyVote,
                    enabled = !isBusy,
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Reset My Vote")
                }
                OutlinedButton(
                    onClick = onResetFaceEnrollment,
                    enabled = !isBusy,
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Re-enroll Face")
                }
            }

            if (!statusMessage.isNullOrBlank()) {
                Text(
                    text = statusMessage,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.primary
                )
            }

            Spacer(modifier = Modifier.height(16.dp))
        }
    }
}
