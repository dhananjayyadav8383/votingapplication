import { useState } from 'react';
import {
  Check,
  CheckSquare,
  Cpu,
  Database,
  Download,
  FileCode2,
  Fingerprint,
  GitBranch,
  Layers,
  LayoutDashboard,
  Menu,
  Palette,
  Scale,
  ScanFace,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Vote,
  X,
} from 'lucide-react';
import { ArchitectureView } from './components/ArchitectureView';
import { AuditKotlinView } from './components/AuditKotlinView';
import { FaceSecurityView } from './components/FaceSecurityView';
import { PrivacySimulatorView } from './components/PrivacySimulatorView';
import { RolesRulesView } from './components/RolesRulesView';
import { SchemaExplorerView } from './components/SchemaExplorerView';
import { Step2AuthComposeView } from './components/Step2AuthComposeView';
import { Step3FaceEnrollmentView } from './components/Step3FaceEnrollmentView';
import { Step4AdminDashboardView } from './components/Step4AdminDashboardView';
import { Step5VoterFlowView } from './components/Step5VoterFlowView';
import { Step6ReceiptResultsTestsView } from './components/Step6ReceiptResultsTestsView';
import { Step7CivicUiOverhaulView } from './components/Step7CivicUiOverhaulView';
import { Step8TflitePipelineView } from './components/Step8TflitePipelineView';
import { Step9NavigationRulesView } from './components/Step9NavigationRulesView';
import { Step10DemoToolsView } from './components/Step10DemoToolsView';
import { LiveVotingApp } from './components/live/LiveVotingApp';
import {
  ARCHITECTURE_LAYERS,
  FIRESTORE_COLLECTIONS,
  FIRESTORE_RULES_CODE,
  SectionId,
} from './data/architectureData';

interface NavItem {
  id: SectionId;
  label: string;
  subtitle: string;
  icon: typeof Layers;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'live-app',
    label: 'Live FaceVote App',
    subtitle: 'Working Auth, Camera & Voting',
    icon: ScanFace,
  },
  {
    id: 'architecture',
    label: 'System Architecture',
    subtitle: 'Kotlin, Compose & Firebase layers',
    icon: Layers,
  },
  {
    id: 'schema',
    label: 'Firestore Schema',
    subtitle: '7 collections & composite indexes',
    icon: Database,
  },
  {
    id: 'privacy',
    label: 'Ballot Privacy',
    subtitle: 'One-vote lock & anonymity simulator',
    icon: Scale,
  },
  {
    id: 'biometrics',
    label: 'Face Embeddings',
    subtitle: 'AES-GCM templates vs. raw photos',
    icon: Fingerprint,
  },
  {
    id: 'rules',
    label: 'Roles & Rules',
    subtitle: 'RBAC, lifecycle & firestore.rules',
    icon: ShieldCheck,
  },
  {
    id: 'audit',
    label: 'Audit & Kotlin DTOs',
    subtitle: 'Hash chain & Kotlin data classes',
    icon: FileCode2,
  },
  {
    id: 'step2-auth',
    label: 'Step 2 · Auth & Compose',
    subtitle: 'Gradle, Material 3 & Role Routing',
    icon: Smartphone,
  },
  {
    id: 'step3-enrollment',
    label: 'Step 3 · Face Enrollment',
    subtitle: 'CameraX, ML Kit & TFLite Template',
    icon: ScanFace,
  },
  {
    id: 'step4-admin',
    label: 'Step 4 · Admin Console',
    subtitle: 'Elections, Candidates & Live Tallies',
    icon: LayoutDashboard,
  },
  {
    id: 'step5-voter',
    label: 'Step 5 · Voter & Ballot',
    subtitle: 'Face Gate, Cosine Match & Receipt',
    icon: Vote,
  },
  {
    id: 'step6-receipts',
    label: 'Step 6 · Receipts & Tests',
    subtitle: 'Results, Edge Cases & JUnit',
    icon: CheckSquare,
  },
  {
    id: 'step7-ui',
    label: 'Step 7 · Civic-Tech UI',
    subtitle: 'Scanner, Cards & Ticket Receipt',
    icon: Palette,
  },
  {
    id: 'step8-tflite',
    label: 'Step 8 · TFLite Pipeline',
    subtitle: 'YUV Crop, MobileFaceNet & Throttle',
    icon: Cpu,
  },
  {
    id: 'step9-sync',
    label: 'Step 9 · State & Rules',
    subtitle: 'AppViewModel, Tx & firestore.rules',
    icon: GitBranch,
  },
  {
    id: 'step10-demo',
    label: 'Step 10 · Demo & Debug',
    subtitle: 'Seed Election, HUD & Reset Tools',
    icon: SlidersHorizontal,
  },
];

export default function App() {
  const [activeSection, setActiveSection] = useState<SectionId>('live-app');
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [exported, setExported] = useState<boolean>(false);

  const currentNav = NAV_ITEMS.find((item) => item.id === activeSection) ?? NAV_ITEMS[0];

  const handleExportBlueprint = () => {
    const blueprint = {
      project: 'Android Face-Recognition Voting System',
      stack: ['Kotlin', 'Jetpack Compose', 'CameraX', 'ML Kit', 'LiteRT', 'Firebase'],
      layers: ARCHITECTURE_LAYERS,
      firestoreCollections: FIRESTORE_COLLECTIONS,
      firestoreRules: FIRESTORE_RULES_CODE,
    };

    const blob = new Blob([JSON.stringify(blueprint, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'facevote-architecture-schema.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setExported(true);
    setTimeout(() => setExported(false), 1800);
  };

  const renderSection = () => {
    switch (activeSection) {
      case 'live-app':
        return <LiveVotingApp />;
      case 'architecture':
        return <ArchitectureView />;
      case 'schema':
        return <SchemaExplorerView />;
      case 'privacy':
        return <PrivacySimulatorView />;
      case 'biometrics':
        return <FaceSecurityView />;
      case 'rules':
        return <RolesRulesView />;
      case 'audit':
        return <AuditKotlinView />;
      case 'step2-auth':
        return <Step2AuthComposeView />;
      case 'step3-enrollment':
        return <Step3FaceEnrollmentView />;
      case 'step4-admin':
        return <Step4AdminDashboardView />;
      case 'step5-voter':
        return <Step5VoterFlowView />;
      case 'step6-receipts':
        return <Step6ReceiptResultsTestsView />;
      case 'step7-ui':
        return <Step7CivicUiOverhaulView />;
      case 'step8-tflite':
        return <Step8TflitePipelineView />;
      case 'step9-sync':
        return <Step9NavigationRulesView />;
      case 'step10-demo':
        return <Step10DemoToolsView />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col border-r border-slate-200 bg-white">
        <div className="flex h-14 items-center border-b border-slate-200 px-5">
          <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            FaceVote Blueprint
          </span>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Architecture sections">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.id === activeSection;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`w-full flex items-start gap-3 rounded-md px-3 py-2.5 text-left transition-colors ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    active ? 'text-blue-300' : 'text-slate-400'
                  }`}
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium leading-tight truncate">{item.label}</p>
                  <p
                    className={`mt-0.5 text-xs leading-tight truncate ${
                      active ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {item.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 text-xs text-slate-500 space-y-1">
          <p className="font-medium text-slate-700">Target Stack</p>
          <p>Kotlin · Jetpack Compose · Firebase</p>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/30"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-50 flex w-72 max-w-[85vw] flex-col bg-white border-r border-slate-200">
            <div className="flex h-14 items-center justify-between border-b border-slate-200 px-5">
              <span className="font-display text-base font-bold text-slate-900">
                FaceVote Blueprint
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Close navigation"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-3">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = item.id === activeSection;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveSection(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-start gap-3 rounded-md px-3 py-2.5 text-left transition-colors ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="mt-0.5 h-4 w-4 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{item.label}</p>
                      <p
                        className={`text-xs truncate ${
                          active ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {item.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-500 whitespace-nowrap">
                {activeSection === 'live-app' ? 'FaceVote System' : 'Architecture Blueprint'}
              </span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-slate-900 truncate">{currentNav.label}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleExportBlueprint}
            className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
          >
            {exported ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>Exported JSON</span>
              </>
            ) : (
              <>
                <Download className="h-3.5 w-3.5" />
                <span>Export Blueprint</span>
              </>
            )}
          </button>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-8 sm:py-8">
          <div className="mx-auto max-w-7xl">{renderSection()}</div>
        </main>
      </div>
    </div>
  );
}
