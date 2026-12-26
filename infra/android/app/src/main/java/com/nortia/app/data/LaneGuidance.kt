package com.nortia.app.data

import org.json.JSONArray

enum class LaneDirection {
    SHARP_LEFT, LEFT, SLIGHT_LEFT, STRAIGHT, SLIGHT_RIGHT, RIGHT, SHARP_RIGHT, UTURN, MERGE_LEFT, MERGE_RIGHT,
}

enum class LaneState { RECOMMENDED, POSSIBLE, INVALID }

data class LaneHint(
    val state: LaneState,
    /** Sentido que se resalta: el de la maniobra si el carril lo permite. */
    val main: LaneDirection,
    /** Resto de sentidos permitidos; se dibujan atenuados. */
    val others: List<LaneDirection>,
)

/** Interpreta los carriles de Valhalla igual que `junctionView.ts` en la web. */
object LaneGuidance {
    private val BITS = listOf(
        4 to LaneDirection.SHARP_LEFT,
        8 to LaneDirection.LEFT,
        16 to LaneDirection.SLIGHT_LEFT,
        2 to LaneDirection.STRAIGHT,
        32 to LaneDirection.SLIGHT_RIGHT,
        64 to LaneDirection.RIGHT,
        128 to LaneDirection.SHARP_RIGHT,
        256 to LaneDirection.UTURN,
        512 to LaneDirection.MERGE_LEFT,
        1024 to LaneDirection.MERGE_RIGHT,
    )
    private val LEFTS = setOf(
        LaneDirection.SHARP_LEFT, LaneDirection.LEFT, LaneDirection.SLIGHT_LEFT, LaneDirection.MERGE_LEFT,
    )
    private val RIGHTS = setOf(
        LaneDirection.SHARP_RIGHT, LaneDirection.RIGHT, LaneDirection.SLIGHT_RIGHT, LaneDirection.MERGE_RIGHT,
    )

    fun parse(lanes: JSONArray?): List<NavigationLane> {
        if (lanes == null) return emptyList()
        return (0 until lanes.length()).mapNotNull { index ->
            val lane = lanes.optJSONObject(index) ?: return@mapNotNull null
            val directions = lane.optInt("directions", 0)
            if (directions == 0) return@mapNotNull null
            NavigationLane(
                directions = directions,
                valid = if (lane.has("valid")) lane.optInt("valid", 0) else null,
                active = if (lane.has("active")) lane.optInt("active", 0) else null,
            )
        }
    }

    fun directions(mask: Int): List<LaneDirection> = BITS.filter { (bit, _) -> mask and bit != 0 }.map { it.second }

    fun state(lane: NavigationLane, maneuverType: Int): LaneState {
        if ((lane.active ?: 0) > 0) return LaneState.RECOMMENDED
        if ((lane.valid ?: 0) > 0) return LaneState.POSSIBLE
        if (lane.active != null || lane.valid != null) return LaneState.INVALID
        val desired = desiredDirection(maneuverType)
        val available = directions(lane.directions)
        val matches = desired in available ||
            (desired == LaneDirection.LEFT && available.any { it in LEFTS }) ||
            (desired == LaneDirection.RIGHT && available.any { it in RIGHTS })
        return if (matches) LaneState.POSSIBLE else LaneState.INVALID
    }

    /** Carriles listos para dibujar, de izquierda a derecha. */
    fun hints(lanes: List<NavigationLane>, maneuverType: Int): List<LaneHint> = lanes.map { lane ->
        val available = directions(lane.directions)
        val useful = directions(lane.active?.takeIf { it > 0 } ?: lane.valid ?: 0)
        val desired = desiredDirection(maneuverType)
        val main = useful.firstOrNull()
            ?: desired.takeIf { it in available }
            ?: available.firstOrNull()
            ?: LaneDirection.STRAIGHT
        LaneHint(state(lane, maneuverType), main, available.filter { it != main })
    }

    fun forManeuver(direction: Maneuver2DDirection): LaneDirection = when (direction) {
        Maneuver2DDirection.LEFT -> LaneDirection.LEFT
        Maneuver2DDirection.SLIGHT_LEFT -> LaneDirection.SLIGHT_LEFT
        Maneuver2DDirection.SHARP_LEFT -> LaneDirection.SHARP_LEFT
        Maneuver2DDirection.RIGHT -> LaneDirection.RIGHT
        Maneuver2DDirection.SLIGHT_RIGHT -> LaneDirection.SLIGHT_RIGHT
        Maneuver2DDirection.SHARP_RIGHT -> LaneDirection.SHARP_RIGHT
        Maneuver2DDirection.UTURN -> LaneDirection.UTURN
        Maneuver2DDirection.STRAIGHT -> LaneDirection.STRAIGHT
    }

    private fun desiredDirection(type: Int): LaneDirection = forManeuver(Maneuver2DEngine.directionFor(type))
}
