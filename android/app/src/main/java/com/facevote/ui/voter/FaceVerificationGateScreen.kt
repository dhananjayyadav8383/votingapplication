package com.facevote.ui.voter

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.facevote.biometric.LivenessPhase
import com.facevote.biometric.PipelineMode
import com.facevote.biometric.RealTimeFacePipelineAnalyzer
import com.facevote.ui.components.BiometricDebugHud
import com.facevote.ui.components.FaceScannerOverlay
import com.facevote.ui.components.ScannerVisualState
import java.util.concurrent.Executors

@Composable
fun FaceVerificationGateScreen(
    electionId: String,
    viewModel: VoterFlowViewModel,
    isDebugHudEnabled: Boolean = false,
    similarityThreshold: Float = 0.78f,
    onThresholdChange: (Float) -> Unit = {},
    onToggleDebugHud: (Boolean) -> Unit = {},
    onVerificationUnlocked: (String) -> Unit,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val uiState by viewModel.verificationState.collectAsStateWithLifecycle()
    val pipelineScope = rememberCoroutineScope()

    LaunchedEffect(similarityThreshold) {
        viewModel.updateThreshold(similarityThreshold)
    }

    var hasCameraPermission by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) ==
                PackageManager.PERMISSION_GRANTED
        )
    }
    val permissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { hasCameraPermission = it }

    LaunchedEffect(electionId) {
        viewModel.startVerificationGate(electionId)
        if (!hasCameraPermission) {
            permissionLauncher.launch(Manifest.permission.CAMERA)
        }
    }

    LaunchedEffect(uiState.outcome) {
        if (uiState.outcome is VerificationGateOutcome.Verified) {
            onVerificationUnlocked(electionId)
        }
    }

    if (uiState.outcome is VerificationGateOutcome.AlreadyVoted) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(24.dp),
            verticalArrangement = Arrangement.Center
        ) {
            Text("Ballot Already Cast", style = MaterialTheme.typography.headlineMedium)
            Spacer(modifier = Modifier.height(8.dp))
            Text(
                "Our records confirm you have already submitted a ballot for this election. One vote per user is strictly enforced.",
                style = MaterialTheme.typography.bodyMedium
            )
            Spacer(modifier = Modifier.height(20.dp))
            Button(onClick = onBack) { Text("Return to Elections") }
        }
        return
    }

    if (!hasCameraPermission) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(24.dp),
            verticalArrangement = Arrangement.Center
        ) {
            Text("Camera Permission Required", style = MaterialTheme.typography.headlineMedium)
            Spacer(modifier = Modifier.height(8.dp))
            Text(
                "Live face verification is required right before unlocking your ballot. If denied previously, enable Camera access in App Settings.",
                style = MaterialTheme.typography.bodyMedium
            )
            Spacer(modifier = Modifier.height(16.dp))
            Button(onClick = { permissionLauncher.launch(Manifest.permission.CAMERA) }) {
                Text("Request Camera Permission")
            }
            Spacer(modifier = Modifier.height(8.dp))
            OutlinedButton(
                onClick = {
                    val intent = Intent(
                        Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.fromParts("package", context.packageName, null)
                    )
                    context.startActivity(intent)
                }
            ) {
                Text("Open App Settings")
            }
        }
        return
    }

    val cameraExecutor = remember { Executors.newSingleThreadExecutor() }
    val previewView = remember { PreviewView(context) }
    val pipelineAnalyzer = remember(viewModel, electionId) {
        RealTimeFacePipelineAnalyzer(
            mode = PipelineMode.VERIFICATION_THROTTLED,
            extractor = viewModel.extractor,
            scope = pipelineScope,
            minInferenceIntervalMs = 250L,
            livenessTracker = viewModel.livenessTracker,
            onQualityUpdate = viewModel::onLiveQualityReport,
            onLivenessUpdate = viewModel::onLiveLivenessUpdate,
            onVerificationEmbedding = viewModel::verifyLiveEmbeddingAndUnlockBallot
        )
    }

    DisposableEffect(lifecycleOwner) {
        val cameraProviderFuture = ProcessCameraProvider.getInstance(context)
        cameraProviderFuture.addListener({
            val cameraProvider = cameraProviderFuture.get()
            val preview = Preview.Builder().build().also {
                it.surfaceProvider = previewView.surfaceProvider
            }

            val imageAnalysis = ImageAnalysis.Builder()
                .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                .build()
                .also { analysis ->
                    analysis.setAnalyzer(cameraExecutor, pipelineAnalyzer)
                }

            cameraProvider.unbindAll()
            cameraProvider.bindToLifecycle(
                lifecycleOwner,
                CameraSelector.DEFAULT_FRONT_CAMERA,
                preview,
                imageAnalysis
            )
        }, ContextCompat.getMainExecutor(context))

        onDispose {
            pipelineAnalyzer.close()
            cameraExecutor.shutdown()
        }
    }

    val (scannerState, statusPill) = when (val outcome = uiState.outcome) {
        is VerificationGateOutcome.Verified ->
            ScannerVisualState.MATCHED to "Match: ${"%.1f".format(outcome.similarityScore * 100)}%"
        is VerificationGateOutcome.Rejected,
        is VerificationGateOutcome.LockedOut ->
            ScannerVisualState.MISMATCH to "Verification mismatch"
        is VerificationGateOutcome.ComparingEmbedding ->
            ScannerVisualState.DETECTING to "Hold steady · Matching"
        else -> when (uiState.liveness.phase) {
            LivenessPhase.PASSED -> ScannerVisualState.MATCHED to "Hold steady"
            LivenessPhase.ACTION_DETECTED -> ScannerVisualState.DETECTING to uiState.liveness.instruction
            LivenessPhase.AWAITING_ACTION -> ScannerVisualState.DETECTING to "Blink to verify"
        }
    }

    Column(modifier = Modifier.fillMaxSize()) {
        Box(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth()
        ) {
            AndroidView(factory = { previewView }, modifier = Modifier.fillMaxSize())

            FaceScannerOverlay(
                visualState = scannerState,
                statusPillText = statusPill
            )

            if (isDebugHudEnabled) {
                BiometricDebugHud(
                    quality = uiState.quality,
                    lastSimilarityScore = uiState.lastSimilarityScore,
                    similarityThreshold = uiState.threshold,
                    onThresholdChange = { next ->
                        viewModel.updateThreshold(next)
                        onThresholdChange(next)
                    },
                    modifier = Modifier
                        .align(Alignment.TopCenter)
                        .padding(top = 40.dp)
                )
            }

            FilledTonalIconButton(
                onClick = { onToggleDebugHud(!isDebugHudEnabled) },
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .padding(12.dp)
            ) {
                Icon(Icons.Outlined.Tune, contentDescription = "Toggle Biometric Debug HUD")
            }
        }

        Surface(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(20.dp)) {
                Text(
                    text = "Cosine Threshold: ${"%.2f".format(uiState.threshold)}",
                    style = MaterialTheme.typography.labelSmall
                )
                Spacer(modifier = Modifier.height(6.dp))

                when (val outcome = uiState.outcome) {
                    is VerificationGateOutcome.ComparingEmbedding -> {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                            Text("Comparing live face embedding against stored template...")
                        }
                    }
                    is VerificationGateOutcome.LockedOut -> {
                        Text(
                            text = "Verification locked after ${outcome.attempts} consecutive mismatches. Return to Elections or contact an Election Officer to re-verify enrollment.",
                            color = MaterialTheme.colorScheme.error,
                            style = MaterialTheme.typography.bodyMedium
                        )
                    }
                    is VerificationGateOutcome.Rejected -> {
                        Text(
                            text = outcome.reason,
                            color = MaterialTheme.colorScheme.error,
                            style = MaterialTheme.typography.bodyMedium
                        )
                        Spacer(modifier = Modifier.height(10.dp))
                        Button(
                            onClick = { viewModel.startVerificationGate(electionId) }
                        ) {
                            Text("Retry Verification")
                        }
                    }
                    else -> {
                        Text(
                            text = "Complete the liveness prompt to unlock your ballot.",
                            style = MaterialTheme.typography.bodyMedium
                        )
                    }
                }

                Spacer(modifier = Modifier.height(12.dp))
                OutlinedButton(onClick = onBack, modifier = Modifier.fillMaxWidth()) {
                    Text("Cancel")
                }
            }
        }
    }
}
