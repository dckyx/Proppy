/**
 * Panel boczny biura w panelu platformy.
 */
"use client";

import { useEffect, useState } from "react";
import { type Agency } from "@/lib/platform/platform-admin";
import { DemoTab } from "./DemoTab";
import { Badge, Modal, Segmented } from "./ui";
import { ActionsTab } from "./agency-tabs/ActionsTab";
import { AdminsTab } from "./agency-tabs/AdminsTab";
import { DataTab } from "./agency-tabs/DataTab";
import { DomainsTab } from "./agency-tabs/DomainsTab";
import { STATE, Tab } from "./agency-tabs/tabs-shared";

export function AgencyDrawer({
  agency,
  onClose,
}: {
  agency: Agency | null;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<Tab>("data");
  // Przy otwarciu innego biura wracamy do pierwszej zakładki (dla demo: zakładka Demo).
  useEffect(
    () => setTab(agency?.is_demo ? "demo" : "data"),
    [agency?.id, agency?.is_demo],
  );

  return (
    <Modal
      open={agency !== null}
      onClose={onClose}
      side
      width="max-w-xl"
      title={
        agency ? (
          <span className="flex items-center gap-2">
            {agency.name}
            <Badge tone={STATE[agency.state][0]}>
              {STATE[agency.state][1]}
            </Badge>
          </span>
        ) : (
          ""
        )
      }
    >
      {agency ? (
        <div className="space-y-5">
          <Segmented
            value={tab}
            onChange={setTab}
            className="w-full [&>button]:flex-1 [&>button]:justify-center"
            options={[
              ...(agency.is_demo
                ? [{ value: "demo" as Tab, label: "Demo" }]
                : []),
              { value: "data", label: "Dane" },
              { value: "domains", label: `Domeny (${agency.domains.length})` },
              { value: "admins", label: "Użytkownicy" },
              { value: "actions", label: "Akcje" },
            ]}
          />
          {tab === "demo" && agency.is_demo ? (
            <DemoTab agency={agency} onClose={onClose} />
          ) : null}
          {tab === "data" ? <DataTab agency={agency} /> : null}
          {tab === "domains" ? <DomainsTab agency={agency} /> : null}
          {tab === "admins" ? <AdminsTab agency={agency} /> : null}
          {tab === "actions" ? (
            <ActionsTab agency={agency} onClose={onClose} />
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}
