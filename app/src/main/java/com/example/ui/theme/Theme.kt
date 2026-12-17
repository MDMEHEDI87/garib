package com.example.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable

private val CosmicDarkColorScheme =
  darkColorScheme(
    primary = CosmosCyan,
    secondary = CosmosViolet,
    tertiary = CosmosRose,
    background = CosmosVoid,
    surface = CosmosSurface,
    onPrimary = CosmosVoid,
    onSecondary = CosmosStarlight,
    onTertiary = CosmosStarlight,
    onBackground = CosmosStarlight,
    onSurface = CosmosStarlight,
  )

@Composable
fun MyApplicationTheme(
  content: @Composable () -> Unit,
) {
  MaterialTheme(
    colorScheme = CosmicDarkColorScheme,
    typography = Typography,
    content = content,
  )
}
