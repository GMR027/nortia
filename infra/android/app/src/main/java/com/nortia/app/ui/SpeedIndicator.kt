package com.nortia.app.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nortia.app.data.SpeedLimits
import kotlin.math.roundToInt

private val OverLimitColor = Color(0xFFB3261E)
private val SignRed = Color(0xFFD32F2F)
private val SignInk = Color(0xFF101820)

/** Velocidad actual y, si se conoce, el límite de la vía. */
@Composable
internal fun SpeedIndicator(speedMps: Double?, limitKmh: Int?, modifier: Modifier = Modifier) {
    val speed = speedMps?.let { (it * 3.6).roundToInt().coerceAtLeast(0) }
    if (speed == null && limitKmh == null) return
    val over = speed != null && SpeedLimits.isOver(speed, limitKmh)
    val description = listOfNotNull(
        if (speed == null) tr("Velocidad no disponible") else trf("Vas a {0} km/h", speed),
        limitKmh?.let { trf("Límite de {0} km/h", it) },
        if (over) tr("Superas el límite") else null,
    ).joinToString(". ")

    Surface(
        modifier = modifier.clearAndSetSemantics { contentDescription = description },
        shape = RoundedCornerShape(16.dp),
        color = if (over) OverLimitColor else MaterialTheme.colorScheme.surface.copy(alpha = 0.93f),
        contentColor = if (over) Color.White else MaterialTheme.colorScheme.onSurface,
        shadowElevation = 4.dp,
        border = BorderStroke(
            1.dp,
            if (over) Color.White.copy(alpha = 0.7f)
            else MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.75f),
        ),
    ) {
        Column(
            modifier = Modifier.widthIn(min = 52.dp).padding(5.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(3.dp),
        ) {
            if (limitKmh != null) {
                Box(
                    Modifier
                        .size(42.dp)
                        .background(Color.White, CircleShape)
                        .border(4.dp, SignRed, CircleShape),
                    contentAlignment = Alignment.Center,
                ) {
                    Text("$limitKmh", color = SignInk, fontSize = 15.sp, fontWeight = FontWeight.Bold)
                }
            }
            Text(speed?.toString() ?: "–", fontSize = 20.sp, lineHeight = 22.sp, fontWeight = FontWeight.Bold)
            Text("km/h", fontSize = 10.sp, lineHeight = 11.sp, fontWeight = FontWeight.SemiBold)
        }
    }
}
