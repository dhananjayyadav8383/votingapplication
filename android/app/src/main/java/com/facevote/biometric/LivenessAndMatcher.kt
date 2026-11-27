package com.facevote.biometric

import com.google.mlkit.vision.face.Face
import kotlin.math.abs
import kotlin.math.sqrt

enum class LivenessPromptType {
    BLINK_BOTH_EYES,
    TURN_HEAD_SLIGHTLY
}

enum class LivenessPhase {
    AWAITING_ACTION,
    ACTION_DETECTED,
    PASSED
}

data class LivenessState(
    val prompt: LivenessPromptType = LivenessPromptType.BLINK_BOTH_EYES,
    val phase: LivenessPhase = LivenessPhase.AWAITING_ACTION,
    val instruction: String = "Look at the camera, then blink both eyes once."
)

class LivenessChallengeTracker(
    private val prompt: LivenessPromptType = LivenessPromptType.BLINK_BOTH_EYES
) {
    private var sawBaselineOpenEyes = false
    private var sawEyesClosed = false
    private var sawTurnPeak = false

    fun reset(): LivenessState {
        sawBaselineOpenEyes = false
        sawEyesClosed = false
        sawTurnPeak = false
        return LivenessState(
            prompt = prompt,
            phase = LivenessPhase.AWAITING_ACTION,
            instruction = when (prompt) {
                LivenessPromptType.BLINK_BOTH_EYES ->
                    "Look at the camera, then blink both eyes once."
                LivenessPromptType.TURN_HEAD_SLIGHTLY ->
                    "Turn your head slightly left or right, then face forward."
            }
        )
    }

    fun evaluate(face: Face): LivenessState {
        return when (prompt) {
            LivenessPromptType.BLINK_BOTH_EYES -> evaluateBlink(face)
            LivenessPromptType.TURN_HEAD_SLIGHTLY -> evaluateHeadTurn(face)
        }
    }

    private fun evaluateBlink(face: Face): LivenessState {
        val left = face.leftEyeOpenProbability ?: return LivenessState(
            prompt = prompt,
            phase = LivenessPhase.AWAITING_ACTION,
            instruction = "Ensure both eyes are visible."
        )
        val right = face.rightEyeOpenProbability ?: return LivenessState(
            prompt = prompt,
            phase = LivenessPhase.AWAITING_ACTION,
            instruction = "Ensure both eyes are visible."
        )

        if (!sawBaselineOpenEyes && left >= 0.70f && right >= 0.70f) {
            sawBaselineOpenEyes = true
        } else if (sawBaselineOpenEyes && !sawEyesClosed && left <= 0.25f && right <= 0.25f) {
            sawEyesClosed = true
            return LivenessState(
                prompt = prompt,
                phase = LivenessPhase.ACTION_DETECTED,
                instruction = "Blink detected. Open eyes and look straight ahead."
            )
        } else if (sawEyesClosed && left >= 0.70f && right >= 0.70f) {
            return LivenessState(
                prompt = prompt,
                phase = LivenessPhase.PASSED,
                instruction = "Liveness verified. Comparing face template..."
            )
        }

        return LivenessState(
            prompt = prompt,
            phase = if (sawEyesClosed) LivenessPhase.ACTION_DETECTED else LivenessPhase.AWAITING_ACTION,
            instruction = if (sawEyesClosed) {
                "Open eyes and hold steady."
            } else {
                "Look at the camera, then blink both eyes once."
            }
        )
    }

    private fun evaluateHeadTurn(face: Face): LivenessState {
        val yaw = face.headEulerAngleY
        if (!sawTurnPeak && abs(yaw) >= 14f) {
            sawTurnPeak = true
            return LivenessState(
                prompt = prompt,
                phase = LivenessPhase.ACTION_DETECTED,
                instruction = "Head turn detected. Now look straight ahead."
            )
        }
        if (sawTurnPeak && abs(yaw) <= 8f) {
            return LivenessState(
                prompt = prompt,
                phase = LivenessPhase.PASSED,
                instruction = "Liveness verified. Comparing face template..."
            )
        }
        return LivenessState(
            prompt = prompt,
            phase = if (sawTurnPeak) LivenessPhase.ACTION_DETECTED else LivenessPhase.AWAITING_ACTION,
            instruction = if (sawTurnPeak) {
                "Return to center and look straight ahead."
            } else {
                "Turn your head slightly left or right, then face forward."
            }
        )
    }
}

object CosineSimilarityMatcher {
    const val DEFAULT_THRESHOLD = 0.78f

    fun cosineSimilarity(a: FloatArray, b: FloatArray): Float {
        require(a.size == b.size && a.isNotEmpty()) {
            "Embedding dimensions must match (${a.size} vs ${b.size})."
        }
        var dot = 0.0
        var normA = 0.0
        var normB = 0.0
        for (i in a.indices) {
            val va = a[i].toDouble()
            val vb = b[i].toDouble()
            dot += va * vb
            normA += va * va
            normB += vb * vb
        }
        val denom = (sqrt(normA) * sqrt(normB)).coerceAtLeast(1e-12)
        return (dot / denom).toFloat().coerceIn(-1f, 1f)
    }

    fun isMatch(
        liveEmbedding: FloatArray,
        storedEmbedding: FloatArray,
        threshold: Float = DEFAULT_THRESHOLD
    ): Pair<Boolean, Float> {
        val score = cosineSimilarity(liveEmbedding, storedEmbedding)
        return (score >= threshold) to score
    }
}
