/**
 * Logowanie do panelu platformy: login + hasło, potem odcisk palca.
 * Treść to tylko dwa pola i przycisk; reszta to efekty z React Bits (Aurora, LightRays,
 * Particles, Noise, SplashCursor, ClickSpark, ElectricBorder, SpotlightCard, GlareHover,
 * StarBorder, ShinyText) - zawsze w ciemnej wersji.
 */
"use client";

import { useState, type InputHTMLAttributes } from "react";
import { call, login } from "@/lib/platform/platform-admin";
import Aurora from "@/components/vendor/react-bits/Aurora";
import ClickSpark from "@/components/vendor/react-bits/ClickSpark";
import ElectricBorder from "@/components/vendor/react-bits/ElectricBorder";
import GlareHover from "@/components/vendor/react-bits/GlareHover";
import LightRays from "@/components/vendor/react-bits/LightRays";
import Noise from "@/components/vendor/react-bits/Noise";
import Particles from "@/components/vendor/react-bits/Particles";
import ShinyText from "@/components/vendor/react-bits/ShinyText";
import SpotlightCard from "@/components/vendor/react-bits/SpotlightCardFx";
import SplashCursor from "@/components/vendor/react-bits/SplashCursor";
import StarBorder from "@/components/vendor/react-bits/StarBorder";
import { errorText } from "./ui";

const AURORA = ["#2563eb", "#7c3aed", "#06b6d4"];
const PARTICLES = ["#67e8f9", "#a78bfa", "#ffffff"];

function GlassInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3.5 text-sm text-white placeholder-white/35 outline-none backdrop-blur transition focus:border-cyan-300/60 focus:bg-white/10 focus:ring-4 focus:ring-cyan-300/10"
    />
  );
}

export function PlatformLogin({ onDone }: { onDone: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit() {
    setError(null);
    setPending(true);
    try {
      await login(username.trim(), password);
      onDone();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#04050d] text-white">
      <ClickSpark
        sparkColor="#67e8f9"
        sparkCount={14}
        sparkRadius={36}
        duration={650}
        glow={0.6}
      >
        <div className="relative flex h-full w-full items-center justify-center overflow-y-auto px-4 py-10">
          {/* Tło: warstwy WebGL i ziarno (nie łapią kliknięć) */}
          <div
            className="pointer-events-none absolute inset-0"
            aria-hidden="true"
          >
            <Aurora
              colorStops={AURORA}
              amplitude={1.1}
              blend={0.6}
              speed={0.7}
              height={0.6}
              glow={0.6}
              brightness={0.8}
              intro={false}
            />
          </div>
          <div
            className="pointer-events-none absolute inset-0 opacity-70"
            aria-hidden="true"
          >
            <LightRays
              raysOrigin="top-center"
              raysColor="#a5f3fc"
              raysSpeed={0.8}
              intensity={0.9}
              followMouse
              intro={false}
            />
          </div>
          <div
            className="pointer-events-none absolute inset-0"
            aria-hidden="true"
          >
            <Particles
              particleCount={140}
              particleColors={PARTICLES}
              moveParticlesOnHover
              connections
              glow={0.8}
              twinkle={0.6}
              intro={false}
            />
          </div>
          <div
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(4,5,13,0.75)_100%)]"
            aria-hidden="true"
          />
          <Noise opacity={0.1} fps={12} blendMode="overlay" />
          <SplashCursor intensity={0.7} zIndex={5} />

          <ElectricBorder
            color="#67e8f9"
            glowColor="#a78bfa"
            borderRadius={24}
            speed={1}
            className="relative z-10 w-full max-w-sm"
          >
            <SpotlightCard
              theme="dark"
              spotlightColor="rgba(103, 232, 249, 0.25)"
              className="w-full rounded-3xl border border-white/10 bg-[#0a0d1c]/70 p-7 shadow-2xl backdrop-blur-xl"
            >
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit();
                }}
              >
                <GlassInput
                  aria-label="Login"
                  placeholder="Login"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  required
                />
                <GlassInput
                  aria-label="Hasło"
                  type="password"
                  placeholder="Hasło"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />

                <GlareHover
                  width="100%"
                  borderRadius="12px"
                  glareColor="#a5f3fc"
                  glareOpacity={0.45}
                >
                  <StarBorder
                    type="submit"
                    disabled={pending || !username || !password}
                    color="#67e8f9"
                    trailColor="#a78bfa"
                    theme="dark"
                    className="w-full disabled:opacity-60"
                  >
                    <ShinyText
                      text="Zaloguj"
                      color="#cffafe"
                      shineColor="#ffffff"
                      speed={2.4}
                      className="text-sm font-medium"
                    />
                  </StarBorder>
                </GlareHover>

                {error ? (
                  <p
                    role="alert"
                    className="rounded-xl bg-red-500/10 px-3 py-2 text-center text-sm text-red-300"
                  >
                    {error}
                  </p>
                ) : null}
              </form>
            </SpotlightCard>
          </ElectricBorder>
        </div>
      </ClickSpark>
    </div>
  );
}

/** Pomocnik dla innych komponentów: wylogowanie. */
export const logout = () => call("POST", "logout", {});
