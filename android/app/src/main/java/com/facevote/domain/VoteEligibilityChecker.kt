package com.facevote.domain

import com.facevote.data.repository.ElectionStatus

sealed interface EligibilityResult {
    data object Eligible : EligibilityResult
    data class Ineligible(val reason: String) : EligibilityResult
}

object VoteEligibilityChecker {
    fun evaluate(
        electionStatus: ElectionStatus,
        isFaceEnrolled: Boolean,
        hasAlreadyVoted: Boolean,
        nowEpochSeconds: Long,
        startAtEpochSeconds: Long,
        endAtEpochSeconds: Long
    ): EligibilityResult {
        if (!isFaceEnrolled) {
            return EligibilityResult.Ineligible(
                "Biometric face enrollment is required before voting."
            )
        }
        if (electionStatus != ElectionStatus.ACTIVE) {
            return EligibilityResult.Ineligible(
                "Election is ${electionStatus.name}. Ballots are only accepted while ACTIVE."
            )
        }
        if (nowEpochSeconds < startAtEpochSeconds || nowEpochSeconds > endAtEpochSeconds) {
            return EligibilityResult.Ineligible(
                "Current time is outside the scheduled voting window."
            )
        }
        if (hasAlreadyVoted) {
            return EligibilityResult.Ineligible(
                "You have already cast a ballot in this election."
            )
        }
        return EligibilityResult.Eligible
    }
}
