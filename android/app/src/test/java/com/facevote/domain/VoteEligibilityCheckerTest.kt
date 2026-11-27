package com.facevote.domain

import com.facevote.data.repository.ElectionStatus
import org.junit.Assert.assertTrue
import org.junit.Test

class VoteEligibilityCheckerTest {

    private val start = 1_700_000_000L
    private val nowInside = 1_700_005_000L
    private val end = 1_700_086_400L

    @Test
    fun `enrolled voter in active election within window and not yet voted is eligible`() {
        val result = VoteEligibilityChecker.evaluate(
            electionStatus = ElectionStatus.ACTIVE,
            isFaceEnrolled = true,
            hasAlreadyVoted = false,
            nowEpochSeconds = nowInside,
            startAtEpochSeconds = start,
            endAtEpochSeconds = end
        )
        assertTrue(result is EligibilityResult.Eligible)
    }

    @Test
    fun `unenrolled voter is blocked even when election is active`() {
        val result = VoteEligibilityChecker.evaluate(
            electionStatus = ElectionStatus.ACTIVE,
            isFaceEnrolled = false,
            hasAlreadyVoted = false,
            nowEpochSeconds = nowInside,
            startAtEpochSeconds = start,
            endAtEpochSeconds = end
        )
        assertTrue(result is EligibilityResult.Ineligible)
    }

    @Test
    fun `already voted user is blocked to enforce one vote per election`() {
        val result = VoteEligibilityChecker.evaluate(
            electionStatus = ElectionStatus.ACTIVE,
            isFaceEnrolled = true,
            hasAlreadyVoted = true,
            nowEpochSeconds = nowInside,
            startAtEpochSeconds = start,
            endAtEpochSeconds = end
        )
        assertTrue(result is EligibilityResult.Ineligible)
    }

    @Test
    fun `draft and closed elections reject voting`() {
        val draft = VoteEligibilityChecker.evaluate(
            electionStatus = ElectionStatus.DRAFT,
            isFaceEnrolled = true,
            hasAlreadyVoted = false,
            nowEpochSeconds = nowInside,
            startAtEpochSeconds = start,
            endAtEpochSeconds = end
        )
        val closed = VoteEligibilityChecker.evaluate(
            electionStatus = ElectionStatus.CLOSED,
            isFaceEnrolled = true,
            hasAlreadyVoted = false,
            nowEpochSeconds = nowInside,
            startAtEpochSeconds = start,
            endAtEpochSeconds = end
        )
        assertTrue(draft is EligibilityResult.Ineligible)
        assertTrue(closed is EligibilityResult.Ineligible)
    }

    @Test
    fun `votes outside startAt and endAt timestamps are rejected`() {
        val tooEarly = VoteEligibilityChecker.evaluate(
            electionStatus = ElectionStatus.ACTIVE,
            isFaceEnrolled = true,
            hasAlreadyVoted = false,
            nowEpochSeconds = start - 60L,
            startAtEpochSeconds = start,
            endAtEpochSeconds = end
        )
        val tooLate = VoteEligibilityChecker.evaluate(
            electionStatus = ElectionStatus.ACTIVE,
            isFaceEnrolled = true,
            hasAlreadyVoted = false,
            nowEpochSeconds = end + 60L,
            startAtEpochSeconds = start,
            endAtEpochSeconds = end
        )
        assertTrue(tooEarly is EligibilityResult.Ineligible)
        assertTrue(tooLate is EligibilityResult.Ineligible)
    }
}
