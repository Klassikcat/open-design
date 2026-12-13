import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
	CMS_HOST_RELEASE_INPUTS,
	cmsHostReleaseFingerprint,
} from "../../next.config";

const workspaceRoot = resolve(process.cwd(), "../..");
const readCmsHostReleaseInput = (
	file: (typeof CMS_HOST_RELEASE_INPUTS)[number],
) => readFileSync(resolve(workspaceRoot, file));

describe("CMS host release fingerprint", () => {
	it("uses the built client when a packaged web server has only some source files", async () => {
		const missing = resolve(workspaceRoot, "apps/web/app/layout.tsx");
		vi.resetModules();
		vi.doMock("node:fs", async (importOriginal) => {
			const fs = await importOriginal<typeof import("node:fs")>();
			return {
				...fs,
				existsSync: (path: string) => path !== missing && fs.existsSync(path),
			};
		});
		try {
			const { default: config } = await import("../../next.config");
			expect(config.env?.NEXT_PUBLIC_CMS_HOST_RELEASE).toBeUndefined();
		} finally {
			vi.doUnmock("node:fs");
			vi.resetModules();
		}
	});

	it("is stable for identical host sources", () => {
		expect(cmsHostReleaseFingerprint(readCmsHostReleaseInput)).toBe(
			cmsHostReleaseFingerprint(readCmsHostReleaseInput),
		);
	});

	it.each(CMS_HOST_RELEASE_INPUTS)(
		"changes when host input %s changes",
		(changedFile) => {
			const baseline = cmsHostReleaseFingerprint(readCmsHostReleaseInput);
			const changedHost = cmsHostReleaseFingerprint((file) =>
				file === changedFile
					? Buffer.concat([
							readCmsHostReleaseInput(file),
							Buffer.from("\n/* changed */"),
						])
					: readCmsHostReleaseInput(file),
			);

			expect(changedHost).not.toBe(baseline);
		},
	);
});
