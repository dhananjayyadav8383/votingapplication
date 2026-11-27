package com.facevote.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

@Immutable
data class CivicSemanticColors(
    val navyPrimary: Color = NavyPrimary,
    val electricIndigo: Color = ElectricIndigo,
    val verifiedEmerald: Color = VerifiedEmerald,
    val verifiedContainer: Color = VerifiedEmeraldContainer,
    val onVerifiedContainer: Color = OnVerifiedEmeraldContainer,
    val warningAmber: Color = WarningAmber,
    val warningContainer: Color = WarningAmberContainer,
    val onWarningContainer: Color = OnWarningAmberContainer,
    val errorCrimson: Color = ErrorCrimson
)

val LocalCivicColors = staticCompositionLocalOf { CivicSemanticColors() }

private val LightCivicColorScheme = lightColorScheme(
    primary = NavyPrimary,
    onPrimary = Color.White,
    primaryContainer = ElectricIndigoContainer,
    onPrimaryContainer = OnElectricIndigoContainer,
    secondary = ElectricIndigo,
    onSecondary = Color.White,
    secondaryContainer = ElectricIndigoContainer,
    onSecondaryContainer = OnElectricIndigoContainer,
    tertiary = VerifiedEmerald,
    onTertiary = Color.White,
    tertiaryContainer = VerifiedEmeraldContainer,
    onTertiaryContainer = OnVerifiedEmeraldContainer,
    background = SoftSlateBackground,
    onBackground = SlateTextPrimary,
    surface = CrispSurface,
    onSurface = SlateTextPrimary,
    surfaceVariant = SoftSlateSurfaceVariant,
    onSurfaceVariant = SlateTextMuted,
    outline = SlateOutline,
    outlineVariant = SlateOutlineVariant,
    error = ErrorCrimson,
    errorContainer = ErrorCrimsonContainer,
    onErrorContainer = OnErrorCrimsonContainer
)

private val DarkCivicColorScheme = darkColorScheme(
    primary = Color(0xFF60A5FA),
    onPrimary = NavyPrimary,
    primaryContainer = Color(0xFF1E3A8A),
    onPrimaryContainer = ElectricIndigoContainer,
    secondary = VerifiedEmerald,
    onSecondary = NavyPrimary,
    background = DarkNavyBackground,
    onBackground = DarkInk,
    surface = DarkNavySurface,
    onSurface = DarkInk,
    surfaceVariant = DarkSlateSurfaceVariant,
    onSurfaceVariant = DarkMuted,
    outline = DarkSlateOutline,
    error = ErrorCrimson
)

@Composable
fun FaceVoteTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    val colorScheme = if (darkTheme) DarkCivicColorScheme else LightCivicColorScheme
    val semanticColors = CivicSemanticColors()

    CompositionLocalProvider(LocalCivicColors provides semanticColors) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = FaceVoteTypography,
            content = content
        )
    }
}
