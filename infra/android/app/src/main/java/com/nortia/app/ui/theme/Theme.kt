package com.nortia.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.sp

val Navy = Color(0xFF0B1A2B)
val NavyDeep = Color(0xFF07111C)
val Graphite = Color(0xFF1A2430)
val Steel = Color(0xFF2B3A49)
val Silver = Color(0xFFAAB6C2)
val Mist = Color(0xFFD7DDE2)
val Paper = Color(0xFFF4F1E8)
val Amber = Color(0xFFF2C200)
val AmberSoft = Color(0xFFFFD84D)
val BlueGray = Color(0xFF5C7186)
val BlueGraySoft = Color(0xFF8FA3B5)
val FocusBlue = Color(0xFF9CC4FF)
val RouteWalk = Color(0xFF2F9E6F)
val RouteBike = Color(0xFF38BDF8)
val RouteCar = Color(0xFF1D4ED8)
val Danger = Color(0xFFC44545)
val Success = Color(0xFF2F9E6F)
val Warning = Color(0xFFE0A100)

private val NortiaColors = darkColorScheme(
    primary = Amber,
    onPrimary = NavyDeep,
    primaryContainer = Color(0xFF4B3F08),
    onPrimaryContainer = AmberSoft,
    secondary = BlueGraySoft,
    onSecondary = NavyDeep,
    secondaryContainer = Color(0xFF253445),
    onSecondaryContainer = Mist,
    tertiary = FocusBlue,
    onTertiary = NavyDeep,
    background = Navy,
    onBackground = Paper,
    surface = Graphite,
    onSurface = Paper,
    surfaceVariant = Steel,
    onSurfaceVariant = Silver,
    surfaceContainer = NavyDeep,
    surfaceContainerHigh = Graphite,
    surfaceContainerHighest = Steel,
    outline = BlueGray,
    outlineVariant = Steel,
    error = Danger,
    onError = Color.White,
)

private val NortiaTypography = Typography(
    headlineLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 32.sp,
        lineHeight = 38.sp,
        letterSpacing = (-0.3).sp,
    ),
    headlineSmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 24.sp,
        lineHeight = 31.sp,
    ),
    titleLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 22.sp,
        lineHeight = 28.sp,
    ),
    titleMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 16.sp,
        lineHeight = 22.sp,
    ),
    bodyLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 18.sp,
        lineHeight = 27.sp,
    ),
    bodyMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 16.sp,
        lineHeight = 24.sp,
    ),
    labelLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 16.sp,
        lineHeight = 22.sp,
    ),
    labelMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Medium,
        fontSize = 14.sp,
        lineHeight = 20.sp,
    ),
)

private val NortiaHighContrastColors = darkColorScheme(
    primary = Color(0xFFFFE066),
    onPrimary = Color(0xFF000000),
    primaryContainer = Color(0xFF5A4A00),
    onPrimaryContainer = Color(0xFFFFFFFF),
    secondary = Color(0xFFE6F0FA),
    onSecondary = Color(0xFF000000),
    secondaryContainer = Color(0xFF26384A),
    onSecondaryContainer = Color(0xFFFFFFFF),
    tertiary = Color(0xFFB8D7FF),
    onTertiary = Color(0xFF000000),
    background = Color(0xFF050B12),
    onBackground = Color(0xFFFFFFFF),
    surface = Color(0xFF0D1620),
    onSurface = Color(0xFFFFFFFF),
    surfaceVariant = Color(0xFF1D2B39),
    onSurfaceVariant = Color(0xFFF0F4F8),
    surfaceContainer = Color(0xFF07111C),
    surfaceContainerHigh = Color(0xFF101C28),
    surfaceContainerHighest = Color(0xFF26384A),
    outline = Color(0xFFC4D2DF),
    outlineVariant = Color(0xFF5C7186),
    error = Color(0xFFFF7A7A),
    onError = Color(0xFF000000),
)

@Composable
fun NortiaTheme(
    textLarge: Boolean = false,
    highContrast: Boolean = false,
    content: @Composable () -> Unit,
) {
    val density = LocalDensity.current
    val scheme = if (highContrast) NortiaHighContrastColors else NortiaColors
    val provider: @Composable () -> Unit = {
        MaterialTheme(
            colorScheme = scheme,
            typography = NortiaTypography,
            content = content,
        )
    }
    if (textLarge) {
        CompositionLocalProvider(
            LocalDensity provides Density(density.density, density.fontScale * 1.18f),
            content = provider,
        )
    } else {
        provider()
    }
}
