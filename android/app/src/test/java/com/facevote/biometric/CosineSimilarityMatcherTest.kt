package com.facevote.biometric

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CosineSimilarityMatcherTest {

    @Test
    fun `identical unit vectors yield similarity of 1_0 and pass threshold`() {
        val v1 = floatArrayOf(0.6f, 0.8f, 0.0f)
        val v2 = floatArrayOf(0.6f, 0.8f, 0.0f)

        val (matched, score) = CosineSimilarityMatcher.isMatch(v1, v2, threshold = 0.78f)

        assertTrue(matched)
        assertEquals(1.0f, score, 1e-5f)
    }

    @Test
    fun `orthogonal vectors yield similarity of 0_0 and fail threshold`() {
        val v1 = floatArrayOf(1.0f, 0.0f, 0.0f)
        val v2 = floatArrayOf(0.0f, 1.0f, 0.0f)

        val (matched, score) = CosineSimilarityMatcher.isMatch(v1, v2, threshold = 0.78f)

        assertFalse(matched)
        assertEquals(0.0f, score, 1e-5f)
    }

    @Test
    fun `cosine similarity is scale-invariant for positive scaling`() {
        val v1 = floatArrayOf(0.5f, 0.5f, 0.70710677f)
        val v2Scaled = floatArrayOf(1.0f, 1.0f, 1.4142135f)

        val score = CosineSimilarityMatcher.cosineSimilarity(v1, v2Scaled)

        assertEquals(1.0f, score, 1e-5f)
    }

    @Test
    fun `configurable threshold controls borderline acceptance`() {
        // cos(theta) = 0.80
        val enrolled = floatArrayOf(1.0f, 0.0f)
        val borderlineProbe = floatArrayOf(0.80f, 0.60f)

        val (passesLoose, _) = CosineSimilarityMatcher.isMatch(enrolled, borderlineProbe, threshold = 0.78f)
        val (passesStrict, score) = CosineSimilarityMatcher.isMatch(enrolled, borderlineProbe, threshold = 0.85f)

        assertEquals(0.80f, score, 1e-4f)
        assertTrue(passesLoose)
        assertFalse(passesStrict)
    }

    @Test(expected = IllegalArgumentException::class)
    fun `mismatched vector dimensions throw IllegalArgumentException`() {
        CosineSimilarityMatcher.cosineSimilarity(floatArrayOf(1f, 0f), floatArrayOf(1f, 0f, 0f))
    }
}
