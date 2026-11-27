package com.facevote

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import com.facevote.ui.navigation.VotingNavHost
import com.facevote.ui.theme.FaceVoteTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            FaceVoteTheme {
                Surface(modifier = Modifier.fillMaxSize()) {
                    VotingNavHost()
                }
            }
        }
    }
}
