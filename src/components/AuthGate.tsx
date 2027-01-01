import { useState } from 'react';
import { ArrowRight, Compass, Layers, Search, Users } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase.ts';

const AUTH_HERO_IMG = '/src/assets/images/auth_facade_hero_1798797110281.jpg';

export function AuthGate() {
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handleSignIn = async () => {
    setError(null);
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Could not complete Google sign-in. Please try again.';
      setError(message.replace(/^Firebase:\s*/i, ''));
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] grid grid-cols-1 lg:grid-cols-12 items-stretch">
      <div className="lg:col-span-6 flex flex-col justify-between p-8 sm:p-12 lg:p-16 bg-white border-r border-[#E4E7EC]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-md bg-[#0F172A] flex items-center justify-center">
            <Layers className="w-4 h-4 text-white" />
          </div>
          <span className="font-display text-xl font-bold tracking-tight text-[#0F172A]">
            Fenestra
          </span>
        </div>

        <div className="max-w-lg my-12">
          <p className="text-xs font-medium text-[#1D4ED8] mb-3 tracking-wide">
            Lead intelligence for architectural aluminium &amp; glass
          </p>
          <h1
            className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#0F172A] leading-[1.15] mb-5"
            style={{ textWrap: 'balance' }}
          >
            Discover real project demand before your competitors quote.
          </h1>
          <p className="text-[15px] leading-relaxed text-[#475569] mb-8">
            Run live web research across public tenders, builder announcements, and commercial
            developments—starting in Ahmedabad and expanding to any market. Extract structured
            requirements, qualify fit with AI, grow architect partnerships, and manage follow-ups
            in one workspace.
          </p>

          <div className="space-y-4 mb-10 border-t border-[#E4E7EC] pt-6">
            <div className="flex items-start gap-3">
              <Search className="w-4 h-4 text-[#1D4ED8] mt-1 shrink-0" />
              <div>
                <h2 className="text-sm font-semibold text-[#0F172A]">Live Web Discovery</h2>
                <p className="text-sm text-[#64748B]">
                  Finds actual public requirements with clickable source URLs and URL extraction.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Compass className="w-4 h-4 text-[#1D4ED8] mt-1 shrink-0" />
              <div>
                <h2 className="text-sm font-semibold text-[#0F172A]">AI Qualification &amp; Scoring</h2>
                <p className="text-sm text-[#64748B]">
                  Evaluates aluminium, curtain wall, and glazing fit with transparent rationale.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Users className="w-4 h-4 text-[#1D4ED8] mt-1 shrink-0" />
              <div>
                <h2 className="text-sm font-semibold text-[#0F172A]">Architect Network &amp; CRM</h2>
                <p className="text-sm text-[#64748B]">
                  Track designers, facade consultants, pipeline stages, outreach drafts, and recurring searches.
                </p>
              </div>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 px-4 py-3 text-sm text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-md"
            >
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleSignIn}
            disabled={signingIn}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-3 px-6 py-3 bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 text-white text-sm font-medium rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] cursor-pointer whitespace-nowrap"
          >
            <span>{signingIn ? 'Signing in...' : 'Continue with Google'}</span>
            {!signingIn && <ArrowRight className="w-4 h-4" />}
          </button>
        </div>

        <p className="text-xs text-[#64748B]">
          Each workspace is private to your signed-in account and saved directly to PostgreSQL.
        </p>
      </div>

      <div className="hidden lg:block lg:col-span-6 relative overflow-hidden bg-[#0F172A]">
        {!imgFailed ? (
          <img
            src={AUTH_HERO_IMG}
            alt="Modern dark anodized aluminium and low-E architectural glass commercial facade in morning light"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-center"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#334155]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/85 via-[#0F172A]/25 to-transparent" />
        <div className="absolute bottom-12 left-12 right-12 text-white max-w-md">
          <p className="text-xs font-medium text-white/80 mb-2">
            First milestone workflow
          </p>
          <p className="font-display text-xl font-medium leading-snug mb-2">
            Search aluminium and glass requirements in Ahmedabad, verify public sources, and save qualified leads to your pipeline.
          </p>
          <p className="text-sm text-white/75">
            Commercial towers · Hospitals · IT campuses · Luxury residences
          </p>
        </div>
      </div>
    </div>
  );
}
