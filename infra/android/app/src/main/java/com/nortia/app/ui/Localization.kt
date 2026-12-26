package com.nortia.app.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf
import com.nortia.app.i18n.Strings

val LocalAppLanguage = staticCompositionLocalOf { "es" }

@Composable
fun tr(text: String): String = Strings.tr(LocalAppLanguage.current, text)

@Composable
fun trf(template: String, vararg args: Any?): String =
    Strings.trfIn(LocalAppLanguage.current, template, *args)
