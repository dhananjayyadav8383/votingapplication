package com.facevote.ui.voter

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.facevote.ui.components.DigitalReceiptTicketCard
import java.security.MessageDigest

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun VoteReceiptScreen(
    receiptCode: String,
    electionTitle: String,
    castTimestamp: String,
    anonymityEnabled: Boolean = true,
    onDone: () -> Unit
) {
    val verificationHash = MessageDigest.getInstance("SHA-256")
        .digest("$receiptCode:$electionTitle:$castTimestamp".toByteArray())
        .joinToString("") { "%02x".format(it) }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Confirmation Receipt", style = MaterialTheme.typography.titleMedium) }
            )
        }
    ) { paddingValues ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
                .padding(20.dp),
            verticalArrangement = Arrangement.SpaceBetween
        ) {
            DigitalReceiptTicketCard(
                receiptCode = receiptCode,
                verificationHash = if (anonymityEnabled) verificationHash else "PLAIN-$receiptCode",
                electionTitle = electionTitle,
                castTimestamp = castTimestamp,
                onSaveReceipt = onDone
            )

            Button(
                onClick = onDone,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(48.dp)
            ) {
                Text("Return to Elections")
            }
        }
    }
}
