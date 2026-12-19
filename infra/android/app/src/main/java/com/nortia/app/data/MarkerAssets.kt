package com.nortia.app.data

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import java.io.File

object MarkerAssets {
    val presets: List<Pair<String, String>> = listOf(
        "arrow_red" to "Flecha roja",
        "car_top" to "Auto blanco",
        "suv_top" to "SUV plateado",
        "car_blue_coupe" to "Cupé azul",
        "car_red_coupe" to "Cupé rojo",
        "suv_blue" to "SUV azul",
        "bike_top" to "Bici naranja",
        "bike_basket" to "Bici con canasta",
        "bike_green" to "Bici verde",
        "bike_black" to "Bici negra",
        "moto_top" to "Moto azul",
        "moto_white" to "Moto blanca",
        "scooter_yellow" to "Scooter amarilla",
        "scooter_blue" to "Scooter azul",
        "truck_top" to "Camión",
        "pedestrian" to "Peatón",
        "custom_png" to "PNG personalizado",
    )

    private val assetNames = mapOf(
        "arrow_red" to "markers/arrow-red.png",
        "car_top" to "markers/car-white.png",
        "suv_top" to "markers/suv-silver.png",
        "car_blue_coupe" to "markers/car-blue-coupe.png",
        "car_red_coupe" to "markers/car-red-coupe.png",
        "suv_blue" to "markers/suv-blue.png",
        "bike_top" to "markers/bike-orange.png",
        "bike_basket" to "markers/bike-basket.png",
        "bike_green" to "markers/bike-green.png",
        "bike_black" to "markers/bike-black.png",
        "moto_top" to "markers/moto-blue.png",
        "moto_white" to "markers/moto-white.png",
        "scooter_yellow" to "markers/scooter-yellow.png",
        "scooter_blue" to "markers/scooter-blue.png",
        "truck_top" to "markers/truck-top.png",
        "pedestrian" to "markers/pedestrian.png",
    )

    private val englishLabels = mapOf(
        "arrow_red" to "Red arrow",
        "car_top" to "White car",
        "suv_top" to "Silver SUV",
        "car_blue_coupe" to "Blue coupe",
        "car_red_coupe" to "Red coupe",
        "suv_blue" to "Blue SUV",
        "bike_top" to "Orange bike",
        "bike_basket" to "Basket bike",
        "bike_green" to "Green bike",
        "bike_black" to "Black bike",
        "moto_top" to "Blue motorcycle",
        "moto_white" to "White motorcycle",
        "scooter_yellow" to "Yellow scooter",
        "scooter_blue" to "Blue scooter",
        "truck_top" to "Truck",
        "pedestrian" to "Pedestrian",
        "custom_png" to "Custom PNG",
    )

    fun label(preset: String): String =
        presets.firstOrNull { it.first == preset }?.second ?: "Flecha roja"

    fun localizedLabel(preset: String, language: String): String =
        if (language == "en") englishLabels[preset] ?: label(preset) else label(preset)

    fun assetPath(preset: String): String? = assetNames[preset] ?: assetNames["arrow_red"]

    fun loadBitmap(context: Context, preset: String, localFile: String?): Bitmap? {
        if (preset == "custom_png" && !localFile.isNullOrBlank()) {
            val file = File(localFile)
            if (file.exists()) {
                try {
                    return BitmapFactory.decodeFile(file.absolutePath)
                } catch (_: Exception) {
                }
            }
        }
        val path = assetPath(preset) ?: return null
        return try {
            context.assets.open(path).use { BitmapFactory.decodeStream(it) }
        } catch (_: Exception) {
            null
        }
    }

    fun assetModel(preset: String, localFile: String?): String {
        if (preset == "custom_png" && !localFile.isNullOrBlank() && File(localFile).exists()) {
            return "file://${File(localFile).absolutePath}"
        }
        val path = assetPath(preset) ?: "markers/arrow-red.png"
        return "file:///android_asset/$path"
    }
}
