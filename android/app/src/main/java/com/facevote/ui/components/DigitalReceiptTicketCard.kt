package com.facevote.ui.components

import android.content.Intent
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Download
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.facevote.ui.theme.LocalCivicColors

@Composable
fun DigitalReceiptTicketCard(
    receiptCode: String,
    verificationHash: String,
    electionTitle: String,
    castTimestamp: String,
    onSaveReceipt: () -> Unit,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val civic = LocalCivicColors.current

    ElevatedCard(
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.elevatedCardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.elevatedCardElevation(defaultElevation = 3.dp),
        modifier = modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            // Top Ticket Header
            Column(modifier = Modifier.padding(20.dp)) {
                Surface(
                    color = civic.verifiedContainer,
                    shape = RoundedCornerShape(6.dp)
                ) {
                    Text(
                        text = "VERIFIED BALLOT RECEIPT",
                        style = MaterialTheme.typography.labelSmall,
                        color = civic.onVerifiedContainer,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                    )
                }
                Spacer(modifier = Modifier.height(12.dp))
                Text(electionTitle, style = MaterialTheme.typography.titleLarge)
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    text = "Cast at $castTimestamp",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            // Perforated Ticket Divider with semicircular edge cutouts
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(24.dp),
                contentAlignment = Alignment.Center
            ) {
                val cutoutColor = MaterialTheme.colorScheme.background
                val dashColor = MaterialTheme.colorScheme.outline
                Canvas(modifier = Modifier.fillMaxWidth().height(24.dp)) {
                    val midY = size.height / 2f
                    drawLine(
                        color = dashColor,
                        start = Offset(16.dp.toPx(), midY),
                        end = Offset(size.width - 16.dp.toPx(), midY),
                        strokeWidth = 1.5.dp.toPx(),
                        pathEffect = PathEffect.dashPathEffect(floatArrayOf(12f, 10f), 0f)
                    )
                    drawCircle(
                        color = cutoutColor,
                        radius = 10.dp.toPx(),
                        center = Offset(0f, midY)
                    )
                    drawCircle(
                        color = cutoutColor,
                        radius = 10.dp.toPx(),
                        center = Offset(size.width, midY)
                    )
                }
            }

            // Bottom Stub: QR Matrix + Verification Hash + Share/Save Actions
            Column(modifier = Modifier.padding(20.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(16.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    // Deterministic QR-style verification grid derived from receiptCode
                    VerificationQrMatrix(
                        seed = "$receiptCode:$verificationHash",
                        modifier = Modifier.size(76.dp)
                    )
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Confirmation ID",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Text(
                            text = receiptCode,
                            style = MaterialTheme.typography.titleLarge,
                            color = civic.electricIndigo
                        )
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(
                            text = "Hash: ${verificationHash.take(20)}...",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }

                Spacer(modifier = Modifier.height(14.dp))
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(
                        imageVector = Icons.Outlined.Lock,
                        contentDescription = null,
                        tint = civic.verifiedEmerald,
                        modifier = Modifier.size(16.dp)
                    )
                    Text(
                        text = "Secret ballot: candidate choice omitted from receipt.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }

                Spacer(modifier = Modifier.height(16.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    OutlinedButton(
                        onClick = onSaveReceipt,
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Download,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(modifier = Modifier.size(6.dp))
                        Text("Save")
                    }
                    Button(
                        onClick = {
                            val shareIntent = Intent(Intent.ACTION_SEND).apply {
                                type = "text/plain"
                                putExtra(
                                    Intent.EXTRA_TEXT,
                                    "FaceVote Confirmation Receipt\nElection: $electionTitle\nReceipt ID: $receiptCode\nHash: $verificationHash\nTimestamp: $castTimestamp"
                                )
                            }
                            context.startActivity(Intent.createChooser(shareIntent, "Share Vote Receipt"))
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = civic.navyPrimary),
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Share,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(modifier = Modifier.size(6.dp))
                        Text("Share")
                    }
                }
            }
        }
    }
}

@Composable
private fun VerificationQrMatrix(seed: String, modifier: Modifier = Modifier) {
    val gridCount = 9
    Canvas(modifier = modifier) {
        val cell = size.width / gridCount
        for (row in 0 until gridCount) {
            for (col in 0 until gridCount) {
                val isFinder = (row < 3 && col < 3) ||
                    (row < 3 && col >= gridCount - 3) ||
                    (row >= gridCount - 3 && col < 3)
                val charCode = seed[(row * gridCount + col) % seed.length].code
                val filled = isFinder || ((charCode + row * 7 + col * 13) % 2 == 0)
                if (filled) {
                    drawRect(
                        color = Color(0xFF0F172A),
                        topLeft = Offset(col * cell, row * cell),
                        size = Size(cell * 0.9f, cell * 0.9f)
                    )
                }
            }
        }
    }
}
