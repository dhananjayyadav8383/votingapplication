package com.facevote.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.facevote.biometric.FaceQualityReport
import com.facevote.ui.theme.LocalCivicColors
import kotlin.math.roundToInt

/**
 * Live Biometric Debug HUD overlaid during Face Verification when enabled in Demo Settings.
 * Displays real-time Cosine Similarity, interactive 0.70..0.95 threshold calibration slider,
 * head Euler angles (Yaw/Pitch/Roll), and eye-open probabilities.
 */
@Composable
fun BiometricDebugHud(
    quality: FaceQualityReport,
    lastSimilarityScore: Float?,
    similarityThreshold: Float,
    onThresholdChange: (Float) -> Unit,
    modifier: Modifier = Modifier
) {
    val civic = LocalCivicColors.current
    val scoreText = lastSimilarityScore?.let { "%.3f (%.1f%%)".format(it, it * 100f) } ?: "Awaiting inference"
    val scorePass = lastSimilarityScore != null && lastSimilarityScore >= similarityThreshold

    Surface(
        color = Color(0xD90F172A),
        contentColor = Color(0xFFF8FAFC),
        shape = RoundedCornerShape(12.dp),
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 8.dp)
    ) {
        Column(modifier = Modifier.padding(12.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "BIOMETRIC DEBUG HUD",
                    style = MaterialTheme.typography.labelSmall,
                    color = Color(0xFF93C5FD)
                )
                Text(
                    text = "Luma ${quality.meanLuma.roundToInt()}",
                    style = MaterialTheme.typography.labelSmall,
                    color = Color(0xFFCBD5E1)
                )
            }

            Spacer(modifier = Modifier.height(6.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = "Cosine: $scoreText",
                    style = MaterialTheme.typography.labelMedium,
                    color = if (scorePass) civic.verified else Color(0xFFF8FAFC)
                )
                Text(
                    text = "Threshold: ${"%.2f".format(similarityThreshold)}",
                    style = MaterialTheme.typography.labelMedium,
                    color = Color(0xFFFBBF24)
                )
            }

            Slider(
                value = similarityThreshold.coerceIn(0.70f, 0.95f),
                onValueChange = onThresholdChange,
                valueRange = 0.70f..0.95f,
                colors = SliderDefaults.colors(
                    thumbColor = Color(0xFF60A5FA),
                    activeTrackColor = Color(0xFF2563EB),
                    inactiveTrackColor = Color(0xFF334155)
                ),
                modifier = Modifier.fillMaxWidth()
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = "Yaw ${quality.headYawY.roundToInt()}° · Pitch ${quality.headPitchX.roundToInt()}° · Roll ${quality.headRollZ.roundToInt()}°",
                    style = MaterialTheme.typography.labelSmall,
                    color = Color(0xFFE2E8F0)
                )
                Text(
                    text = "Eyes L ${(quality.leftEyeOpenProb * 100).roundToInt()}% · R ${(quality.rightEyeOpenProb * 100).roundToInt()}%",
                    style = MaterialTheme.typography.labelSmall,
                    color = Color(0xFFE2E8F0)
                )
            }
        }
    }
}
