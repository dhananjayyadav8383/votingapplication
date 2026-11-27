package com.facevote.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.dp
import com.facevote.ui.theme.LocalCivicColors

enum class ScannerVisualState {
    DETECTING,
    WARNING,
    MATCHED,
    MISMATCH
}

@Composable
fun FaceScannerOverlay(
    visualState: ScannerVisualState,
    statusPillText: String,
    modifier: Modifier = Modifier
) {
    val civicColors = LocalCivicColors.current

    val targetRingColor = when (visualState) {
        ScannerVisualState.DETECTING -> civicColors.electricIndigo
        ScannerVisualState.WARNING -> civicColors.warningAmber
        ScannerVisualState.MATCHED -> civicColors.verifiedEmerald
        ScannerVisualState.MISMATCH -> civicColors.errorCrimson
    }

    val ringColor by animateColorAsState(
        targetValue = targetRingColor,
        animationSpec = tween(durationMillis = 280),
        label = "scannerRingColor"
    )

    val infiniteTransition = rememberInfiniteTransition(label = "scannerPulse")
    val pulseFraction by infiniteTransition.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 1500, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "pulseFraction"
    )
    val bracketBreath by infiniteTransition.animateFloat(
        initialValue = 0f,
        targetValue = 6f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 1100, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "bracketBreath"
    )

    Box(modifier = modifier.fillMaxSize()) {
        Canvas(
            modifier = Modifier
                .fillMaxSize()
                .graphicsLayer(compositingStrategy = CompositingStrategy.Offscreen)
        ) {
            drawRect(Color(0xFF0F172A).copy(alpha = 0.62f))

            val ovalW = size.width * 0.66f
            val ovalH = ovalW * 1.26f
            val left = (size.width - ovalW) / 2f
            val top = (size.height - ovalH) / 2f - 18f

            // Transparent camera cutout
            drawOval(
                color = Color.Transparent,
                topLeft = Offset(left, top),
                size = Size(ovalW, ovalH),
                blendMode = BlendMode.Clear
            )

            // Smoothly expanding pulse halo
            val haloExpand = pulseFraction * 18.dp.toPx()
            val haloAlpha = (1f - pulseFraction) * 0.45f
            drawOval(
                color = ringColor.copy(alpha = haloAlpha),
                topLeft = Offset(left - haloExpand / 2f, top - haloExpand / 2f),
                size = Size(ovalW + haloExpand, ovalH + haloExpand),
                style = Stroke(width = 2.dp.toPx())
            )

            // Primary scanning ring
            drawOval(
                color = ringColor,
                topLeft = Offset(left, top),
                size = Size(ovalW, ovalH),
                style = Stroke(width = 3.5.dp.toPx())
            )

            // Animated corner brackets framing the scanner zone
            val pad = 12.dp.toPx() + bracketBreath
            val bLeft = left - pad
            val bTop = top - pad
            val bRight = left + ovalW + pad
            val bBottom = top + ovalH + pad
            val cornerLen = 22.dp.toPx()
            val bracketStroke = 3.dp.toPx()

            // Top-Left
            drawLine(ringColor, Offset(bLeft, bTop), Offset(bLeft + cornerLen, bTop), bracketStroke, StrokeCap.Round)
            drawLine(ringColor, Offset(bLeft, bTop), Offset(bLeft, bTop + cornerLen), bracketStroke, StrokeCap.Round)
            // Top-Right
            drawLine(ringColor, Offset(bRight, bTop), Offset(bRight - cornerLen, bTop), bracketStroke, StrokeCap.Round)
            drawLine(ringColor, Offset(bRight, bTop), Offset(bRight, bTop + cornerLen), bracketStroke, StrokeCap.Round)
            // Bottom-Left
            drawLine(ringColor, Offset(bLeft, bBottom), Offset(bLeft + cornerLen, bBottom), bracketStroke, StrokeCap.Round)
            drawLine(ringColor, Offset(bLeft, bBottom), Offset(bLeft, bBottom - cornerLen), bracketStroke, StrokeCap.Round)
            // Bottom-Right
            drawLine(ringColor, Offset(bRight, bBottom), Offset(bRight - cornerLen, bBottom), bracketStroke, StrokeCap.Round)
            drawLine(ringColor, Offset(bRight, bBottom), Offset(bRight, bBottom - cornerLen), bracketStroke, StrokeCap.Round)
        }

        // Real-time floating status pill
        Surface(
            color = Color(0xFF0F172A).copy(alpha = 0.86f),
            shape = RoundedCornerShape(999.dp),
            tonalElevation = 4.dp,
            modifier = Modifier
                .align(Alignment.TopCenter)
                .padding(top = 48.dp, start = 20.dp, end = 20.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 9.dp)
            ) {
                Canvas(modifier = Modifier.size(8.dp)) {
                    drawCircle(color = ringColor)
                }
                Text(
                    text = statusPillText,
                    style = MaterialTheme.typography.labelLarge,
                    color = Color.White
                )
            }
        }
    }
}
