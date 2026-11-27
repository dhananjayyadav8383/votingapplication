package com.facevote.biometric

import android.graphics.Bitmap
import android.os.SystemClock
import androidx.annotation.OptIn
import androidx.camera.core.ExperimentalGetImage
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.face.Face
import com.google.mlkit.vision.face.FaceDetection
import com.google.mlkit.vision.face.FaceDetectorOptions
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.abs

enum class PipelineMode {
    ENROLLMENT_MASTER_3_FRAMES,
    VERIFICATION_THROTTLED
}

class RealTimeFacePipelineAnalyzer(
    private val mode: PipelineMode,
    private val extractor: FaceEmbeddingExtractor,
    private val scope: CoroutineScope,
    private val minInferenceIntervalMs: Long = 250L,
    private val livenessTracker: LivenessChallengeTracker? = null,
    private val onQualityUpdate: (FaceQualityReport) -> Unit,
    private val onLivenessUpdate: (LivenessState) -> Unit = {},
    private val onEnrollmentFrameCaptured: (collected: Int, total: Int, masterEmbedding: FloatArray?) -> Unit = { _, _, _ -> },
    private val onVerificationEmbedding: (FloatArray) -> Unit = {}
) : ImageAnalysis.Analyzer {

    private val detector = FaceDetection.getClient(
        FaceDetectorOptions.Builder()
            .setPerformanceMode(FaceDetectorOptions.PERFORMANCE_MODE_ACCURATE)
            .setLandmarkMode(FaceDetectorOptions.LANDMARK_MODE_ALL)
            .setClassificationMode(FaceDetectorOptions.CLASSIFICATION_MODE_ALL)
            .setMinFaceSize(0.25f)
            .build()
    )

    private val isProcessingInference = AtomicBoolean(false)
    private var lastInferenceAtMs = 0L
    private val enrollmentBuffer = mutableListOf<FloatArray>()
    private var enrollmentCompleted = false

    fun resetEnrollmentBuffer() {
        enrollmentBuffer.forEach { it.fill(0f) }
        enrollmentBuffer.clear()
        enrollmentCompleted = false
    }

    fun close() {
        detector.close()
        resetEnrollmentBuffer()
    }

    @OptIn(ExperimentalGetImage::class)
    override fun analyze(imageProxy: ImageProxy) {
        val mediaImage = imageProxy.image
        if (mediaImage == null) {
            imageProxy.close()
            return
        }

        val luma = computeMeanLuma(imageProxy)
        val rotation = imageProxy.imageInfo.rotationDegrees
        val inputImage = InputImage.fromMediaImage(mediaImage, rotation)

        detector.process(inputImage)
            .addOnSuccessListener { faces ->
                val report = buildQualityReport(faces, luma, inputImage.width, inputImage.height)
                onQualityUpdate(report)

                if (faces.size != 1) {
                    imageProxy.close()
                    return@addOnSuccessListener
                }

                val face = faces.first()

                if (mode == PipelineMode.VERIFICATION_THROTTLED && livenessTracker != null) {
                    val liveness = livenessTracker.evaluate(face)
                    onLivenessUpdate(liveness)
                    if (liveness.phase != LivenessPhase.PASSED) {
                        imageProxy.close()
                        return@addOnSuccessListener
                    }
                }

                // Require eyes open, centered head pose, and balanced lighting before TFLite extraction
                if (!report.isReadyToCapture) {
                    imageProxy.close()
                    return@addOnSuccessListener
                }

                if (mode == PipelineMode.ENROLLMENT_MASTER_3_FRAMES && enrollmentCompleted) {
                    imageProxy.close()
                    return@addOnSuccessListener
                }

                val now = SystemClock.elapsedRealtime()
                val elapsedSinceLast = now - lastInferenceAtMs
                if (elapsedSinceLast < minInferenceIntervalMs || !isProcessingInference.compareAndSet(false, true)) {
                    // Throttled frame: close immediately to keep CameraX + Compose at 60fps
                    imageProxy.close()
                    return@addOnSuccessListener
                }

                lastInferenceAtMs = now

                // Convert YUV_420_888 to upright 112x112 face Bitmap before closing ImageProxy
                var face112: Bitmap? = null
                try {
                    face112 = YuvToBitmapConverter.toUprightFace112(
                        imageProxy = imageProxy,
                        boundingBox = face.boundingBox,
                        mirrorHorizontally = true,
                        targetSize = 112
                    )
                } finally {
                    imageProxy.close()
                }

                val bitmapForInference = face112 ?: run {
                    isProcessingInference.set(false)
                    return@addOnSuccessListener
                }

                scope.launch(Dispatchers.Default) {
                    try {
                        val embedding = extractor.extractNormalizedEmbedding(bitmapForInference)
                        handleEmbeddingResult(embedding)
                    } finally {
                        if (!bitmapForInference.isRecycled) {
                            bitmapForInference.recycle()
                        }
                        isProcessingInference.set(false)
                    }
                }
            }
            .addOnFailureListener {
                imageProxy.close()
            }
    }

    private fun handleEmbeddingResult(embedding: FloatArray) {
        when (mode) {
            PipelineMode.ENROLLMENT_MASTER_3_FRAMES -> {
                enrollmentBuffer.add(embedding)
                val count = enrollmentBuffer.size
                if (count < 3) {
                    onEnrollmentFrameCaptured(count, 3, null)
                } else {
                    val masterTemplate = extractor.averageAndNormalize(enrollmentBuffer)
                    enrollmentBuffer.forEach { it.fill(0f) }
                    enrollmentBuffer.clear()
                    enrollmentCompleted = true
                    onEnrollmentFrameCaptured(3, 3, masterTemplate)
                }
            }
            PipelineMode.VERIFICATION_THROTTLED -> {
                onVerificationEmbedding(embedding)
            }
        }
    }

    private fun buildQualityReport(
        faces: List<Face>,
        luma: Float,
        width: Int,
        height: Int
    ): FaceQualityReport {
        if (faces.isEmpty()) {
            return FaceQualityReport(
                status = FaceGateStatus.NO_FACE,
                guidance = "No face detected. Position your face inside the guide.",
                faceCount = 0,
                meanLuma = luma
            )
        }
        if (faces.size > 1) {
            return FaceQualityReport(
                status = FaceGateStatus.MULTIPLE_FACES,
                guidance = "Multiple faces detected. Ensure only you are in frame.",
                faceCount = faces.size,
                meanLuma = luma
            )
        }
        val face = faces.first()
        val yawY = face.headEulerAngleY
        val pitchX = face.headEulerAngleX
        val rollZ = face.headEulerAngleZ
        val leftEye = face.leftEyeOpenProbability ?: 0f
        val rightEye = face.rightEyeOpenProbability ?: 0f

        val status = when {
            luma < 55f || luma > 220f -> FaceGateStatus.POOR_LIGHTING
            abs(yawY) > 12f || abs(pitchX) > 12f || abs(rollZ) > 10f -> FaceGateStatus.POSE_OUT_OF_RANGE
            leftEye < 0.70f || rightEye < 0.70f -> FaceGateStatus.EYES_CLOSED
            else -> FaceGateStatus.READY
        }

        val guidance = when (status) {
            FaceGateStatus.POOR_LIGHTING -> "Adjust lighting so your face is evenly lit."
            FaceGateStatus.POSE_OUT_OF_RANGE -> "Look straight ahead with a level head pose."
            FaceGateStatus.EYES_CLOSED -> "Keep both eyes open."
            FaceGateStatus.READY -> "Hold steady · Capturing 3-frame template"
            else -> "Center your face inside the oval."
        }

        return FaceQualityReport(
            status = status,
            guidance = guidance,
            faceCount = 1,
            headYawY = yawY,
            headPitchX = pitchX,
            headRollZ = rollZ,
            leftEyeOpenProb = leftEye,
            rightEyeOpenProb = rightEye,
            meanLuma = luma,
            faceBoundingBox = face.boundingBox,
            imageWidth = width,
            imageHeight = height
        )
    }

    private fun computeMeanLuma(imageProxy: ImageProxy): Float {
        val yPlane = imageProxy.planes.firstOrNull() ?: return 128f
        val buffer = yPlane.buffer
        buffer.rewind()
        var sum = 0L
        var count = 0
        val step = 16
        while (buffer.remaining() > 0) {
            val pos = buffer.position()
            sum += (buffer.get().toInt() and 0xFF)
            count++
            if (pos + step < buffer.limit()) {
                buffer.position(pos + step)
            } else {
                break
            }
        }
        return if (count == 0) 128f else sum.toFloat() / count
    }
}
