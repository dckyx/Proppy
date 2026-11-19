/**
 * Wybór agenta z wyszukiwarką — po lokalnej, już pobranej liście zespołu.
 */
"use client";

import {
  Avatar,
  SearchPicker,
  searchLocal,
  type SearchPickerProps,
} from "@/components/crm/ui";
import type { CrmAgentOption } from "@/lib/crm/clients";

type AgentPickerProps = Pick<
  SearchPickerProps<CrmAgentOption>,
  | "label"
  | "placeholder"
  | "hint"
  | "error"
  | "disabled"
  | "className"
  | "clearable"
  | "limit"
> & {
  agents: CrmAgentOption[];
  value: number | null;
  onChange: (id: number | null) => void;
};

export const agentName = (a: CrmAgentOption) =>
  `${a.first_name} ${a.last_name}`.trim() || a.email;

export function AgentPicker({
  agents,
  value,
  onChange,
  label = "Agent",
  placeholder = "Szukaj agenta…",
  ...rest
}: AgentPickerProps) {
  return (
    <SearchPicker<CrmAgentOption>
      {...rest}
      label={label}
      placeholder={placeholder}
      value={agents.find((a) => a.id === value) ?? null}
      onChange={(a) => onChange(a?.id ?? null)}
      searchKey={agents.length}
      search={searchLocal(agents, (a) => `${agentName(a)} ${a.email}`)}
      getKey={(a) => a.id}
      getLabel={agentName}
      getDescription={(a) => a.email}
      renderLeading={(a) => <Avatar name={agentName(a)} size="sm" />}
      emptyText={(q) => (q ? `Nie znaleziono agenta „${q}”.` : "Brak agentów.")}
    />
  );
}
