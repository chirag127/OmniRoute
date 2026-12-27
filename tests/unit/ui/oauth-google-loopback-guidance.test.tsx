// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildGoogleLoopbackHint } from "@/lib/oauth/utils/googleLoopbackHint";
import { OAuthManualInputPanel } from "@/shared/components/OAuthModalPanels";

vi.mock("next-intl", () => ({
  useTranslations: () => Object.assign((key: string) => key, { rich: (key: string) => key }),
}));
const roots: Array<{ root: Root; element: HTMLDivElement }> = [];

async function renderNotice(provider: string, redirectUri: unknown) {
  const element = document.createElement("div");
  document.body.appendChild(element);
  const root = createRoot(element);
  roots.push({ root, element });
  const isGoogleOAuth = provider === "antigravity" || provider === "agy";
  await act(async () => {
    root.render(
      <OAuthManualInputPanel
        provider={provider}
        isGoogleOAuth={isGoogleOAuth}
        isTrueLocalhost={false}
        googleHint={
          isGoogleOAuth
            ? buildGoogleLoopbackHint(
                provider,
                { hostname: "omni.example.com", port: "", protocol: "https:" },
                redirectUri
              )
            : null
        }
        authUrl=""
        callbackUrl=""
        placeholderUrl="/callback"
        canSubmit={false}
        onCallbackUrlChange={() => {}}
        onSubmit={() => {}}
        onClose={() => {}}
      />
    );
  });
  return element;
}

describe("Google remote callback notices", () => {
  beforeEach(() => {
    (
      globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
  });
  afterEach(() => {
    for (const { root, element } of roots.splice(0)) {
      act(() => root.unmount());
      element.remove();
    }
  });

  for (const provider of ["antigravity", "agy"]) {
    for (const redirect of ["https://omni.example.com/callback", undefined, "invalid"]) {
      it(`${provider} shows no localhost-error or tunnel advice for ${String(redirect)}`, async () => {
        const element = await renderNotice(provider, redirect);
        expect(element.textContent).not.toContain("remoteAccessInfo");
        expect(element.textContent).not.toContain("googleLoopbackTitle");
        const values = [...element.querySelectorAll("input")].map((input) => input.value);
        expect(values.some((value) => value.startsWith("ssh "))).toBe(false);
        expect(element.textContent).toContain("step1OpenUrl");
      });
    }
  }

  it("renders the authorized loopback port, not the public HTTPS port", async () => {
    const element = await renderNotice("antigravity", "http://127.0.0.1:20128/callback");
    const values = [...element.querySelectorAll("input")].map((input) => input.value);
    expect(values).toContain("ssh -L 20128:127.0.0.1:20128 <user>@omni.example.com");
    expect(values).toContain("npx omniroute login antigravity");
    expect(element.textContent).toContain("googleLoopbackTitle");
    expect(element.textContent).not.toContain("remoteAccessInfo");
  });

  it("preserves non-Google remote callback instructions", async () => {
    const element = await renderNotice("cline", undefined);
    expect(element.textContent).toContain("remoteAccessInfo");
    expect(element.textContent).not.toContain("googleLoopbackTitle");
  });
});
