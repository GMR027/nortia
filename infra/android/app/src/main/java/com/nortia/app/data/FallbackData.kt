package com.nortia.app.data

object FallbackData {
    val categories: List<PoiCategory> = listOf(
        PoiCategory("gas_station", "gas_station", "Gasolinera", "Gas station", "fuel", mapOf("amenity" to listOf("fuel"))),
        PoiCategory("hospital", "hospital", "Hospital", "Hospital", "hospital", mapOf("amenity" to listOf("hospital"))),
        PoiCategory("pharmacy", "pharmacy", "Farmacia", "Pharmacy", "pill", mapOf("amenity" to listOf("pharmacy"))),
        PoiCategory("restaurant", "restaurant", "Restaurante", "Restaurant", "utensils", mapOf("amenity" to listOf("restaurant"))),
        PoiCategory("park", "park", "Parque", "Park", "trees", mapOf("leisure" to listOf("park"))),
        PoiCategory("museum", "museum", "Museo", "Museum", "landmark", mapOf("tourism" to listOf("museum"))),
        PoiCategory("bank", "bank", "Banco", "Bank", "banknote", mapOf("amenity" to listOf("bank"))),
        PoiCategory("supermarket", "supermarket", "Supermercado", "Supermarket", "cart", mapOf("shop" to listOf("supermarket"))),
        PoiCategory("parking", "parking", "Estacionamiento", "Parking", "parking", mapOf("amenity" to listOf("parking"))),
        PoiCategory("ev_charging", "ev_charging", "Recarga EV", "EV charging", "zap", mapOf("amenity" to listOf("charging_station"))),
    )
}
