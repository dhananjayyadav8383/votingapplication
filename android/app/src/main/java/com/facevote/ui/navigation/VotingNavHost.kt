package com.facevote.ui.navigation

import android.net.Uri
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.facevote.biometric.MobileFaceNetTfliteExtractor
import com.facevote.data.repository.BallotReceiptResult
import com.facevote.ui.AppDestinationState
import com.facevote.ui.AppViewModel
import com.facevote.ui.admin.AdminDashboardScreen
import com.facevote.ui.auth.SignInScreen
import com.facevote.ui.auth.SignUpScreen
import com.facevote.ui.enrollment.FaceEnrollmentScreen
import com.facevote.ui.enrollment.FaceEnrollmentViewModel
import com.facevote.ui.results.ElectionResultsScreen
import com.facevote.ui.voter.BallotCastingScreen
import com.facevote.ui.voter.FaceVerificationGateScreen
import com.facevote.ui.voter.VoteReceiptScreen
import com.facevote.ui.voter.VoterFlowViewModel
import com.facevote.ui.voter.VoterHomeScreen

object Routes {
    const val SPLASH = "splash"
    const val SIGN_IN = "auth/sign_in"
    const val SIGN_UP = "auth/sign_up"
    const val VOTER_HOME = "voter/home"
    const val FACE_ENROLLMENT = "voter/face_enrollment"
    const val FACE_VERIFICATION_GATE = "voter/verify/{electionId}"
    const val BALLOT_CASTING = "voter/ballot/{electionId}"
    const val VOTE_RECEIPT = "voter/receipt/{receiptCode}/{electionTitle}/{castTimestamp}"
    const val ELECTION_RESULTS = "elections/results/{electionId}"
    const val ADMIN_DASHBOARD = "admin/dashboard"

    fun verificationGate(electionId: String) = "voter/verify/${Uri.encode(electionId)}"
    fun ballotCasting(electionId: String) = "voter/ballot/${Uri.encode(electionId)}"
    fun results(electionId: String) = "elections/results/${Uri.encode(electionId)}"
    fun voteReceipt(receipt: BallotReceiptResult): String {
        return "voter/receipt/${Uri.encode(receipt.receiptCode)}/${Uri.encode(receipt.electionTitle)}/${Uri.encode(receipt.castAtIso)}"
    }
}

@Composable
fun VotingNavHost(appViewModel: AppViewModel = viewModel()) {
    val navController = rememberNavController()
    val context = LocalContext.current.applicationContext
    val voterFlowViewModel = remember {
        VoterFlowViewModel(embeddingExtractor = MobileFaceNetTfliteExtractor(context))
    }
    val appState by appViewModel.appState.collectAsStateWithLifecycle()

    LaunchedEffect(appState.destination) {
        val target = when (appState.destination) {
            AppDestinationState.Loading -> null
            AppDestinationState.Unauthenticated -> Routes.SIGN_IN
            is AppDestinationState.VoterNeedsFaceEnrollment -> Routes.FACE_ENROLLMENT
            is AppDestinationState.VoterDashboard -> Routes.VOTER_HOME
            is AppDestinationState.AdminConsole -> Routes.ADMIN_DASHBOARD
        }
        if (target != null && navController.currentDestination?.route != target) {
            navController.navigate(target) {
                popUpTo(0) { inclusive = true }
                launchSingleTop = true
            }
        }
    }

    NavHost(
        navController = navController,
        startDestination = Routes.SPLASH
    ) {
        composable(Routes.SPLASH) {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator()
            }
        }

        composable(Routes.SIGN_IN) {
            SignInScreen(
                formState = appState.authForm,
                onEmailChange = appViewModel::onEmailChange,
                onPasswordChange = appViewModel::onPasswordChange,
                onSignInClick = appViewModel::signIn,
                onNavigateToSignUp = {
                    appViewModel.clearFormErrors()
                    navController.navigate(Routes.SIGN_UP)
                }
            )
        }

        composable(Routes.SIGN_UP) {
            SignUpScreen(
                formState = appState.authForm,
                onFullNameChange = appViewModel::onFullNameChange,
                onVoterIdChange = appViewModel::onVoterIdChange,
                onEmailChange = appViewModel::onEmailChange,
                onPasswordChange = appViewModel::onPasswordChange,
                onConfirmPasswordChange = appViewModel::onConfirmPasswordChange,
                onSignUpClick = appViewModel::signUp,
                onNavigateToSignIn = {
                    appViewModel.clearFormErrors()
                    navController.popBackStack()
                }
            )
        }

        composable(Routes.FACE_ENROLLMENT) {
            val enrollmentVm = remember {
                FaceEnrollmentViewModel(
                    embeddingExtractor = MobileFaceNetTfliteExtractor(context)
                )
            }
            FaceEnrollmentScreen(
                viewModel = enrollmentVm,
                onEnrollmentComplete = {
                    // AppViewModel's users/{uid} listener transitions automatically to VoterDashboard
                },
                onCancel = {
                    if (!navController.popBackStack()) {
                        appViewModel.signOut()
                    }
                }
            )
        }

        composable(Routes.VOTER_HOME) {
            val voter = appState.destination as? AppDestinationState.VoterDashboard
            val pendingEnroll = appState.destination as? AppDestinationState.VoterNeedsFaceEnrollment
            val email = voter?.email ?: pendingEnroll?.email.orEmpty()

            VoterHomeScreen(
                voterEmail = email,
                appViewModel = appViewModel,
                onNavigateToEnrollment = { navController.navigate(Routes.FACE_ENROLLMENT) },
                onStartVoteVerification = { electionId ->
                    val savedReceipt = appViewModel.receiptForElection(electionId)
                    if (savedReceipt != null) {
                        navController.navigate(Routes.voteReceipt(savedReceipt))
                    } else {
                        navController.navigate(Routes.verificationGate(electionId))
                    }
                },
                onOpenSavedReceipt = { receipt ->
                    navController.navigate(Routes.voteReceipt(receipt))
                },
                onSignOut = appViewModel::signOut
            )
        }

        composable(
            route = Routes.FACE_VERIFICATION_GATE,
            arguments = listOf(navArgument("electionId") { type = NavType.StringType })
        ) { backStackEntry ->
            val electionId = Uri.decode(backStackEntry.arguments?.getString("electionId").orEmpty())
            val savedReceipt = appState.votedReceiptsByElection[electionId]

            LaunchedEffect(savedReceipt) {
                if (savedReceipt != null) {
                    navController.navigate(Routes.voteReceipt(savedReceipt)) {
                        popUpTo(Routes.VOTER_HOME) { inclusive = false }
                    }
                }
            }

            if (savedReceipt == null) {
                FaceVerificationGateScreen(
                    electionId = electionId,
                    viewModel = voterFlowViewModel,
                    isDebugHudEnabled = appState.isDebugHudEnabled,
                    similarityThreshold = appState.similarityThreshold,
                    onThresholdChange = appViewModel::setSimilarityThreshold,
                    onToggleDebugHud = appViewModel::toggleDebugHud,
                    onVerificationUnlocked = { unlockedId ->
                        navController.navigate(Routes.ballotCasting(unlockedId)) {
                            popUpTo(Routes.FACE_VERIFICATION_GATE) { inclusive = true }
                        }
                    },
                    onBack = { navController.popBackStack() }
                )
            }
        }

        composable(
            route = Routes.BALLOT_CASTING,
            arguments = listOf(navArgument("electionId") { type = NavType.StringType })
        ) { backStackEntry ->
            val electionId = Uri.decode(backStackEntry.arguments?.getString("electionId").orEmpty())
            val savedReceipt = appState.votedReceiptsByElection[electionId]

            // Prevent re-entering the ballot screen if vote already exists in real-time StateFlow
            LaunchedEffect(savedReceipt) {
                if (savedReceipt != null) {
                    voterFlowViewModel.clearBallotState()
                    navController.navigate(Routes.voteReceipt(savedReceipt)) {
                        popUpTo(Routes.VOTER_HOME) { inclusive = false }
                    }
                }
            }

            if (savedReceipt == null) {
                BallotCastingScreen(
                    electionId = electionId,
                    viewModel = voterFlowViewModel,
                    onBallotCast = { receipt ->
                        navController.navigate(Routes.voteReceipt(receipt)) {
                            popUpTo(Routes.VOTER_HOME) { inclusive = false }
                        }
                    },
                    onDone = {
                        navController.popBackStack(Routes.VOTER_HOME, inclusive = false)
                    }
                )
            }
        }

        composable(
            route = Routes.VOTE_RECEIPT,
            arguments = listOf(
                navArgument("receiptCode") { type = NavType.StringType },
                navArgument("electionTitle") { type = NavType.StringType },
                navArgument("castTimestamp") { type = NavType.StringType }
            )
        ) { backStackEntry ->
            VoteReceiptScreen(
                receiptCode = Uri.decode(backStackEntry.arguments?.getString("receiptCode").orEmpty()),
                electionTitle = Uri.decode(backStackEntry.arguments?.getString("electionTitle").orEmpty()),
                castTimestamp = Uri.decode(backStackEntry.arguments?.getString("castTimestamp").orEmpty()),
                anonymityEnabled = true,
                onDone = { navController.popBackStack(Routes.VOTER_HOME, inclusive = false) }
            )
        }

        composable(
            route = Routes.ELECTION_RESULTS,
            arguments = listOf(navArgument("electionId") { type = NavType.StringType })
        ) { backStackEntry ->
            val electionId = Uri.decode(backStackEntry.arguments?.getString("electionId").orEmpty())
            ElectionResultsScreen(
                electionId = electionId,
                onBack = { navController.popBackStack() }
            )
        }

        composable(Routes.ADMIN_DASHBOARD) {
            val admin = appState.destination as? AppDestinationState.AdminConsole
            AdminDashboardScreen(
                adminEmail = admin?.email.orEmpty(),
                onSignOut = appViewModel::signOut,
                appViewModel = appViewModel
            )
        }
    }
}
