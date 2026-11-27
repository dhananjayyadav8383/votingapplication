package com.facevote.ui.enrollment

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.facevote.biometric.FaceEmbeddingExtractor
import com.facevote.biometric.FaceQualityReport
import com.facevote.security.TemplateCryptoManager
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

sealed interface EnrollmentSaveState {
    data object Idle : EnrollmentSaveState
    data object Processing : EnrollmentSaveState
    data object Success : EnrollmentSaveState
    data class Error(val message: String) : EnrollmentSaveState
}

data class FaceEnrollmentUiState(
    val quality: FaceQualityReport = FaceQualityReport(),
    val framesCollected: Int = 0,
    val framesRequired: Int = 3,
    val saveState: EnrollmentSaveState = EnrollmentSaveState.Idle
)

class FaceEnrollmentViewModel(
    private val embeddingExtractor: FaceEmbeddingExtractor,
    private val cryptoManager: TemplateCryptoManager = TemplateCryptoManager(),
    private val auth: FirebaseAuth = FirebaseAuth.getInstance(),
    private val firestore: FirebaseFirestore = FirebaseFirestore.getInstance()
) : ViewModel() {

    val extractor: FaceEmbeddingExtractor
        get() = embeddingExtractor

    private val _uiState = MutableStateFlow(FaceEnrollmentUiState())
    val uiState: StateFlow<FaceEnrollmentUiState> = _uiState.asStateFlow()

    fun onQualityReport(report: FaceQualityReport) {
        if (_uiState.value.saveState is EnrollmentSaveState.Processing) return
        _uiState.update { it.copy(quality = report) }
    }

    fun onEnrollmentFrameCaptured(
        collected: Int,
        total: Int,
        masterEmbedding: FloatArray?
    ) {
        _uiState.update {
            it.copy(
                framesCollected = collected,
                framesRequired = total
            )
        }
        if (masterEmbedding != null) {
            enrollAveragedMasterTemplate(masterEmbedding)
        }
    }

    fun enrollAveragedMasterTemplate(masterEmbedding: FloatArray) {
        val uid = auth.currentUser?.uid
        if (uid == null) {
            masterEmbedding.fill(0f)
            _uiState.update {
                it.copy(saveState = EnrollmentSaveState.Error("Authenticated voter session required."))
            }
            return
        }

        if (_uiState.value.saveState is EnrollmentSaveState.Processing ||
            _uiState.value.saveState is EnrollmentSaveState.Success
        ) {
            masterEmbedding.fill(0f)
            return
        }

        viewModelScope.launch {
            _uiState.update { it.copy(saveState = EnrollmentSaveState.Processing) }
            try {
                val encrypted = cryptoManager.encryptEmbedding(masterEmbedding)

                val templateRef = firestore.collection("face_templates").document(uid)
                val userRef = firestore.collection("users").document(uid)

                val batch = firestore.batch()
                batch.set(
                    templateRef,
                    hashMapOf(
                        "uid" to uid,
                        "encryptedEmbedding" to encrypted.encryptedEmbeddingBase64,
                        "iv" to encrypted.ivBase64,
                        "keyWrapId" to encrypted.keyWrapId,
                        "embeddingDim" to embeddingExtractor.embeddingDimension,
                        "modelVersion" to embeddingExtractor.modelVersion,
                        "livenessMethod" to "3_FRAME_AVG_POSE_EYES_OPEN",
                        "framesAveraged" to _uiState.value.framesRequired,
                        "templateHash" to encrypted.templateHashSha256,
                        "templateStatus" to "ACTIVE",
                        "enrolledAt" to FieldValue.serverTimestamp()
                    )
                )
                batch.update(
                    userRef,
                    mapOf(
                        "isFaceEnrolled" to true,
                        "enrollmentStatus" to "VERIFIED",
                        "faceTemplateVersion" to FieldValue.increment(1),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                )
                batch.commit().await()

                _uiState.update { it.copy(saveState = EnrollmentSaveState.Success) }
            } catch (ex: Exception) {
                _uiState.update {
                    it.copy(
                        saveState = EnrollmentSaveState.Error(
                            ex.localizedMessage ?: "Failed to enroll biometric template."
                        )
                    )
                }
            } finally {
                // Zero plaintext master embedding from heap RAM immediately
                masterEmbedding.fill(0f)
            }
        }
    }

    fun resetError() {
        _uiState.update {
            it.copy(
                framesCollected = 0,
                saveState = EnrollmentSaveState.Idle
            )
        }
    }
}
