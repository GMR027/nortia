package com.nortia.app.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import com.nortia.app.data.LaneDirection
import com.nortia.app.data.LaneGuidance
import com.nortia.app.data.LaneState
import com.nortia.app.data.NavigationLane

/** Carriles reales de la vía, de izquierda a derecha, con el que conviene. */
@Composable
internal fun LaneStrip(
    lanes: List<NavigationLane>,
    maneuverType: Int,
    modifier: Modifier = Modifier,
) {
    val hints = LaneGuidance.hints(lanes, maneuverType)
    val primary = MaterialTheme.colorScheme.primary
    val onPrimary = MaterialTheme.colorScheme.onPrimary
    val content = MaterialTheme.colorScheme.onBackground
    Row(
        modifier = modifier,
        horizontalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterHorizontally),
    ) {
        hints.forEachIndexed { index, lane ->
            val stateLabel = tr(
                when (lane.state) {
                    LaneState.RECOMMENDED -> "Recomendado"
                    LaneState.POSSIBLE -> "Posible"
                    LaneState.INVALID -> "No válido"
                },
            )
            val description = trf("Carril {0} de {1}: {2}", index + 1, hints.size, stateLabel)
            val arrow = when (lane.state) {
                LaneState.RECOMMENDED -> onPrimary
                LaneState.POSSIBLE -> content
                LaneState.INVALID -> content.copy(alpha = 0.35f)
            }
            Surface(
                modifier = Modifier
                    .weight(1f, fill = false)
                    .widthIn(max = 56.dp)
                    .height(36.dp)
                    .clearAndSetSemantics { contentDescription = description },
                shape = RoundedCornerShape(8.dp),
                color = when (lane.state) {
                    LaneState.RECOMMENDED -> primary
                    LaneState.POSSIBLE -> content.copy(alpha = 0.10f)
                    LaneState.INVALID -> Color.Transparent
                },
                border = BorderStroke(
                    1.dp,
                    when (lane.state) {
                        LaneState.RECOMMENDED -> primary
                        LaneState.POSSIBLE -> content.copy(alpha = 0.45f)
                        LaneState.INVALID -> content.copy(alpha = 0.12f)
                    },
                ),
            ) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Canvas(Modifier.size(28.dp)) {
                        val scale = size.minDimension / LANE_ARROW_BOX
                        for (direction in lane.others) {
                            drawLaneArrow(direction, arrow.copy(alpha = arrow.alpha * 0.32f), Offset.Zero, scale)
                        }
                        drawLaneArrow(lane.main, arrow, Offset.Zero, scale)
                    }
                }
            }
        }
    }
}

internal const val LANE_ARROW_BOX = 40f

/** Flecha de carril en un cuadro de 40 × 40; la derecha es el espejo de la izquierda. */
internal fun DrawScope.drawLaneArrow(direction: LaneDirection, color: Color, topLeft: Offset, scale: Float) {
    val mirrored = direction == LaneDirection.RIGHT || direction == LaneDirection.SLIGHT_RIGHT ||
        direction == LaneDirection.SHARP_RIGHT || direction == LaneDirection.MERGE_RIGHT
    val path = Path().apply {
        when (direction) {
            LaneDirection.STRAIGHT -> {
                moveTo(20f, 36f); lineTo(20f, 7f)
                moveTo(12f, 15f); lineTo(20f, 6f); lineTo(28f, 15f)
            }
            LaneDirection.LEFT, LaneDirection.RIGHT -> {
                moveTo(20f, 36f); lineTo(20f, 20f); quadraticTo(20f, 12f, 12f, 12f); lineTo(6f, 12f)
                moveTo(12f, 5f); lineTo(5f, 12f); lineTo(12f, 19f)
            }
            LaneDirection.SLIGHT_LEFT, LaneDirection.MERGE_LEFT,
            LaneDirection.SLIGHT_RIGHT, LaneDirection.MERGE_RIGHT,
            -> {
                moveTo(20f, 36f); lineTo(20f, 24f); lineTo(9f, 10f)
                moveTo(8f, 19f); lineTo(8f, 9f); lineTo(18f, 9f)
            }
            LaneDirection.SHARP_LEFT, LaneDirection.SHARP_RIGHT -> {
                moveTo(20f, 36f); lineTo(20f, 11f); lineTo(9f, 23f)
                moveTo(8f, 13f); lineTo(8f, 24f); lineTo(19f, 24f)
            }
            LaneDirection.UTURN -> {
                moveTo(25f, 36f); lineTo(25f, 14f); quadraticTo(25f, 6f, 18f, 6f)
                quadraticTo(11f, 6f, 11f, 14f); lineTo(11f, 26f)
                moveTo(4f, 20f); lineTo(11f, 27f); lineTo(18f, 20f)
            }
        }
    }
    withTransform({
        translate(topLeft.x, topLeft.y)
        scale(scale, scale, Offset.Zero)
        if (mirrored) scale(-1f, 1f, Offset(LANE_ARROW_BOX / 2f, 0f))
    }) {
        drawPath(path, color = color, style = Stroke(width = 5f, cap = StrokeCap.Round, join = StrokeJoin.Round))
    }
}
