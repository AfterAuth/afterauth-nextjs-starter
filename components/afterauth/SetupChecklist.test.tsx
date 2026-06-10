import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";

import { SetupChecklist } from "@/components/afterauth/SetupChecklist";
import { buildSetupStatus } from "@/lib/setup-status";

test("setup checklist renders live inferred states without manual checkboxes", () => {
  const status = buildSetupStatus({
    envPresent: true,
    configResult: {
      ok: true,
      status: "ready",
      environment: "test",
      activationConfig: {
        action: {
          protectedActionKey: "research_annotation_api",
          label: "Classify research snippets",
          primaryVerb: "Classify snippets",
          unitSingular: "snippet",
          unitPlural: "snippets",
        },
        allowanceCopy: {
          empty: "No snippets used.",
          remainingTemplate: "{remaining} snippets left",
          exhausted: "No snippets left.",
        },
        statusCopy: {},
        milestones: [],
        reasonCopy: {},
      },
    },
  });
  const markup = renderToStaticMarkup(<SetupChecklist status={status} />);

  assert.match(markup, /Live setup status/);
  assert.match(markup, /Dashboard config loaded/);
  assert.match(markup, /Server env present/);
  assert.match(markup, /Ready for proof/);
  assert.match(markup, /Run the first protected action/);
  assert.doesNotMatch(markup, /type="checkbox"/);
  assert.doesNotMatch(markup, /ak_test_/);
});
