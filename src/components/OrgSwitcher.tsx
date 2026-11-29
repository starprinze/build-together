import { Building2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Lets a user who belongs to several organisations pick which one to work in. */
export function OrgSwitcher() {
  const { organizations, managedOrgId, selectOrg } = useAuth();
  if (organizations.length < 2) return null;
  return (
    <Select value={managedOrgId ?? undefined} onValueChange={selectOrg}>
      <SelectTrigger className="h-9 w-[180px] text-sm" aria-label="Switch organisation">
        <Building2 className="h-4 w-4 mr-1 shrink-0" />
        <SelectValue placeholder="Organisation" />
      </SelectTrigger>
      <SelectContent>
        {organizations.map((o) => (
          <SelectItem key={o.id} value={o.id}>
            {o.name} <span className="text-muted-foreground capitalize">· {o.role}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}