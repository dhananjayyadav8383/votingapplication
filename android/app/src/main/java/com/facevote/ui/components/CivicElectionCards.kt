package com.facevote.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.unit.dp
import com.facevote.ui.theme.LocalCivicColors
import kotlinx.coroutines.delay

enum class CivicElectionBadge { ACTIVE, UPCOMING, CLOSED }

@Composable
fun CivicElectionCard(
    title: String,
    description: String,
    badge: CivicElectionBadge,
    endAtEpochMillis: Long,
    votesCast: Int,
    eligibleVoters: Int,
    actionLabel: String,
    onActionClick: () -> Unit,
    actionEnabled: Boolean = true,
    hasVoted: Boolean = false,
    modifier: Modifier = Modifier
) {
    val civic = LocalCivicColors.current
    var nowMillis by remember { mutableLongStateOf(System.currentTimeMillis()) }

    LaunchedEffect(endAtEpochMillis, badge) {
        while (badge == CivicElectionBadge.ACTIVE || badge == CivicElectionBadge.UPCOMING) {
            nowMillis = System.currentTimeMillis()
            delay(1_000L)
        }
    }

    val remainingSeconds = ((endAtEpochMillis - nowMillis) / 1000L).coerceAtLeast(0L)
    val hours = remainingSeconds / 3600L
    val mins = (remainingSeconds % 3600L) / 60L
    val secs = remainingSeconds % 60L
    val countdownText = when (badge) {
        CivicElectionBadge.ACTIVE -> "Closes in ${hours}h ${mins}m ${secs}s"
        CivicElectionBadge.UPCOMING -> "Opens in ${hours}h ${mins}m ${secs}s"
        CivicElectionBadge.CLOSED -> "Polls closed"
    }

    val (badgeBg, badgeFg) = when (badge) {
        CivicElectionBadge.ACTIVE -> civic.verifiedContainer to civic.onVerifiedContainer
        CivicElectionBadge.UPCOMING -> civic.warningContainer to civic.onWarningContainer
        CivicElectionBadge.CLOSED -> MaterialTheme.colorScheme.surfaceVariant to MaterialTheme.colorScheme.onSurfaceVariant
    }

    val turnoutTarget = if (eligibleVoters > 0) {
        (votesCast.toFloat() / eligibleVoters.toFloat()).coerceIn(0f, 1f)
    } else 0f
    val animatedTurnout by animateFloatAsState(
        targetValue = turnoutTarget,
        animationSpec = spring(stiffness = Spring.StiffnessLow),
        label = "turnoutProgress"
    )

    ElevatedCard(
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.elevatedCardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.elevatedCardElevation(defaultElevation = 2.dp),
        modifier = modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(18.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Surface(color = badgeBg, shape = RoundedCornerShape(6.dp)) {
                        Text(
                            text = badge.name,
                            style = MaterialTheme.typography.labelSmall,
                            color = badgeFg,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                        )
                    }
                    if (hasVoted) {
                        Surface(color = civic.verifiedContainer, shape = RoundedCornerShape(6.dp)) {
                            Text(
                                text = "VOTED",
                                style = MaterialTheme.typography.labelSmall,
                                color = civic.onVerifiedContainer,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                            )
                        }
                    }
                }
                Text(
                    text = countdownText,
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            Spacer(modifier = Modifier.height(10.dp))
            Text(title, style = MaterialTheme.typography.titleLarge)
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = description,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )

            Spacer(modifier = Modifier.height(14.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text("Turnout", style = MaterialTheme.typography.labelSmall)
                Text(
                    text = "$votesCast / $eligibleVoters (${(animatedTurnout * 100).toInt()}%)",
                    style = MaterialTheme.typography.labelSmall
                )
            }
            Spacer(modifier = Modifier.height(6.dp))
            LinearProgressIndicator(
                progress = { animatedTurnout },
                color = civic.electricIndigo,
                trackColor = MaterialTheme.colorScheme.surfaceVariant,
                strokeCap = StrokeCap.Round,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(6.dp)
            )

            Spacer(modifier = Modifier.height(16.dp))
            Button(
                onClick = onActionClick,
                enabled = actionEnabled,
                colors = ButtonDefaults.buttonColors(
                    containerColor = if (hasVoted) civic.verified else civic.electricIndigo
                ),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(44.dp)
            ) {
                Text(actionLabel)
            }
        }
    }
}

@Composable
fun TactileCandidateCard(
    name: String,
    partyOrSymbol: String,
    manifesto: String,
    selected: Boolean,
    onSelect: () -> Unit,
    modifier: Modifier = Modifier
) {
    val civic = LocalCivicColors.current
    val haptic = LocalHapticFeedback.current

    val borderColor by animateColorAsState(
        targetValue = if (selected) civic.electricIndigo else MaterialTheme.colorScheme.outlineVariant,
        label = "candidateBorder"
    )
    val containerColor by animateColorAsState(
        targetValue = if (selected) Color(0xFFEFF6FF) else MaterialTheme.colorScheme.surface,
        label = "candidateContainer"
    )
    val cardScale by animateFloatAsState(
        targetValue = if (selected) 1.01f else 1.0f,
        animationSpec = spring(dampingRatio = Spring.DampingRatioMediumBouncy),
        label = "candidateScale"
    )

    ElevatedCard(
        onClick = {
            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
            onSelect()
        },
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.elevatedCardColors(containerColor = containerColor),
        elevation = CardDefaults.elevatedCardElevation(defaultElevation = if (selected) 4.dp else 1.dp),
        modifier = modifier
            .fillMaxWidth()
            .scale(cardScale)
    ) {
        Surface(
            color = Color.Transparent,
            shape = RoundedCornerShape(14.dp),
            border = BorderStroke(if (selected) 2.dp else 1.dp, borderColor),
            modifier = Modifier.fillMaxWidth()
        ) {
            Row(
                modifier = Modifier.padding(16.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(name, style = MaterialTheme.typography.titleMedium)
                    Text(
                        text = partyOrSymbol,
                        style = MaterialTheme.typography.bodyMedium,
                        color = civic.electricIndigo
                    )
                    if (manifesto.isNotBlank()) {
                        Spacer(modifier = Modifier.height(6.dp))
                        Text(
                            text = manifesto,
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
                RadioButton(
                    selected = selected,
                    onClick = {
                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        onSelect()
                    },
                    colors = RadioButtonDefaults.colors(selectedColor = civic.electricIndigo)
                )
            }
        }
    }
}
