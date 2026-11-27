package com.facevote.ui.enrollment

import android.Manifest
import android.content.pm.PackageManager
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
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.LinearProgressIndicator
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
import com.facevote.biometric.FaceGateStatus
import com.facevote.biometric.PipelineMode
import com.facevote.biometric.RealTimeFacePipelineAnalyzer
import com.facevote.ui.components.FaceScannerOverlay
import com.facevote.ui.components.ScannerVisualState
import java.util.concurrent.Executors
import kotlin.math.roundToInt

@Composable
fun FaceEnrollmentScreen(
    viewModel: FaceEnrollmentViewModel,
    onEnrollmentComplete: () -> Unit,
    onCancel: () -> Unit
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val pipelineScope = rememberCoroutineScope()

    var hasCameraPermission by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) ==
                PackageManager.PERMISSION_GRANTED
        )
    }

    val permissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        hasCameraPermission = granted
    }

    LaunchedEffect(Unit) {
        if (!hasCameraPermission) {
            permissionLauncher.launch(Manifest.permission.CAMERA)
        }
    }

    LaunchedEffect(uiState.saveState) {
        if (uiState.saveState is EnrollmentSaveState.Success) {
            onEnrollmentComplete()
        }
    }

    if (!hasCameraPermission) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(24.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(
                text = "Camera Access Required",
                style = MaterialTheme.typography.headlineMedium
            )
            Spacer(modifier = Modifier.height(8.dp))
            Text(
                text = "FaceVote processes frames solely in volatile memory to extract an encrypted face template. No raw photos are stored.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Spacer(modifier = Modifier.height(20.dp))
            Button(onClick = { permissionLauncher.launch(Manifest.permission.CAMERA) }) {
                Text("Grant Camera Permission")
            }
        }
        return
    }

    val cameraExecutor = remember { Executors.newSingleThreadExecutor() }
    val previewView = remember { PreviewView(context) }
    val pipelineAnalyzer = remember(viewModel) {
        RealTimeFacePipelineAnalyzer(
            mode = PipelineMode.ENROLLMENT_MASTER_3_FRAMES,
            extractor = viewModel.extractor,
            scope = pipelineScope,
            minInferenceIntervalMs = 220L,
            onQualityUpdate = viewModel::onQualityReport,
            onEnrollmentFrameCaptured = viewModel::onEnrollmentFrameCaptured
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
                .also {
                    it.setAnalyzer(cameraExecutor, pipelineAnalyzer)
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

    val quality = uiState.quality
    val scannerState = when {
        uiState.saveState is EnrollmentSaveState.Processing -> ScannerVisualState.MATCHED
        uiState.saveState is EnrollmentSaveState.Error -> ScannerVisualState.MISMATCH
        quality.status == FaceGateStatus.READY -> ScannerVisualState.MATCHED
        quality.status == FaceGateStatus.NO_FACE || quality.status == FaceGateStatus.MULTIPLE_FACES ->
            ScannerVisualState.MISMATCH
        else -> ScannerVisualState.WARNING
    }

    val statusPill = when {
        uiState.saveState is EnrollmentSaveState.Processing -> "Encrypting master template"
        uiState.framesCollected > 0 && uiState.framesCollected < uiState.framesRequired ->
            "Sampling frame ${uiState.framesCollected}/${uiState.framesRequired}"
        quality.isReadyToCapture -> "Hold steady · Sampling 3 frames"
        else -> quality.guidance
    }

    Column(modifier = Modifier.fillMaxSize()) {
        Box(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth()
        ) {
            AndroidView(
                factory = { previewView },
                modifier = Modifier.fillMaxSize()
            )

            FaceScannerOverlay(
                visualState = scannerState,
                statusPillText = statusPill
            )
        }

        Surface(
            color = MaterialTheme.colorScheme.surface,
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(20.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = "Faces: ${quality.faceCount}",
                        style = MaterialTheme.typography.labelSmall
                    )
                    Text(
                        text = "Yaw ${quality.headYawY.roundToInt()}° · Pitch ${quality.headPitchX.roundToInt()}°",
                        style = MaterialTheme.typography.labelSmall
                    )
                    Text(
                        text = "Frames: ${uiState.framesCollected}/${uiState.framesRequired}",
                        style = MaterialTheme.typography.labelSmall
                    )
                }

                Spacer(modifier = Modifier.height(10.dp))
                LinearProgressIndicator(
                    progress = {
                        uiState.framesCollected.toFloat() / uiState.framesRequired.coerceAtLeast(1)
                    },
                    modifier = Modifier.fillMaxWidth()
                )

                if (uiState.saveState is EnrollmentSaveState.Error) {
                    Spacer(modifier = Modifier.height(10.dp))
                    Text(
                        text = (uiState.saveState as EnrollmentSaveState.Error).message,
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.error
                    )
                }

                Spacer(modifier = Modifier.height(16.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    OutlinedButton(
                        onClick = onCancel,
                        enabled = uiState.saveState !is EnrollmentSaveState.Processing,
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Back")
                    }

                    Button(
                        onClick = {
                            pipelineAnalyzer.resetEnrollmentBuffer()
                            viewModel.resetError()
                        },
                        enabled = uiState.saveState is EnrollmentSaveState.Error ||
                            uiState.saveState is EnrollmentSaveState.Processing,
                        modifier = Modifier.weight(2f)
                    ) {
                        if (uiState.saveState is EnrollmentSaveState.Processing) {
                            CircularProgressIndicator(
                                strokeWidth = 2.dp,
                                color = MaterialTheme.colorScheme.onPrimary,
                                modifier = Modifier.size(18.dp)
                            )
                        } else if (uiState.saveState is EnrollmentSaveState.Error) {
                            Text("Retry 3-Frame Capture")
                        } else {
                            Text("Auto-Capturing (${uiState.framesCollected}/3)")
                        }
                    }
                }
            }
        }
    }
}
