import {
  CircleNotchIcon as Spinner, DeviceMobileIcon as Smartphone, EyeIcon as Eye, EyeSlashIcon as EyeOff,
  FingerprintIcon as Fingerprint, KeyIcon as KeyRound, LockOpenIcon as LockOpen, PlugsConnectedIcon as PlugZap,
  ReceiptIcon as Receipt, ShieldCheckIcon as ShieldCheck, ShieldWarningIcon as ShieldAlert, WifiHighIcon as Wifi,
} from "@phosphor-icons/react"

import { CopyButton } from "@/components/copy-button"
import { SectionError } from "@/components/section-error"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { CardHeading } from "@/components/card-heading"
import { Card, CardAction, CardContent, CardHeader } from "@/components/ui/card"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { InfoButton } from "@/features/guide/info-button"
import { useSavedProfiles, type Revealed } from "@/features/wifi/use-saved-profiles"
import type { SavedProfileSummary } from "@/lib/types"

const PHONE_NAME = /iphone|android|galaxy|redmi|poco|pixel|xiaomi|huawei|honor|oneplus|oppo|vivo|realme|infinix|tecno|nokia|motorola/i

interface SavedCardProps {
  profiles: SavedProfileSummary[] | null
  error: string | null
  onRead: (name: string) => void
}

/** Saved Wi-Fi networks; a password is only read when the user clicks the eye. */
export function SavedCard({ profiles, error, onRead }: SavedCardProps) {
  const { revealed, toggle } = useSavedProfiles(onRead)
  const sorted = profiles ? [...profiles].sort((a, b) => Number(b.current) - Number(a.current)) : null

  return (
    <Card>
      <CardHeader>
        <CardHeading icon={KeyRound} title="Saved networks" count={profiles?.length} />
        <CardAction><InfoButton topic="saved" /></CardAction>
      </CardHeader>
      <CardContent>
        {error && <SectionError message={error} />}
        {!sorted && !error && <Skeleton className="h-64 w-full" />}
        {sorted && (
          <ScrollArea className="h-72 pr-3">
            <div className="space-y-2">
              {sorted.map(({ name, current }) => {
                const state = revealed[name]
                const Icon = current ? Wifi : PHONE_NAME.test(name) ? Smartphone : Wifi
                return (
                  <div key={name} className="rounded-lg border p-2.5">
                    <div className="flex items-center gap-3">
                      <Icon className="size-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate text-sm">{name}</span>
                      {current && <Badge>Connected</Badge>}
                      <Tooltip>
                        <TooltipTrigger render={<Button variant="ghost" size="icon-sm" onClick={() => toggle(name)} aria-label={state ? "Hide" : "Show password"} />}>
                          {state === "loading" ? <Spinner className="animate-spin" /> : state ? <EyeOff /> : <Eye />}
                        </TooltipTrigger>
                        <TooltipContent>{state ? "Hide" : "Show password & details"}</TooltipContent>
                      </Tooltip>
                    </div>
                    {state && state !== "loading" && <ProfileDetails state={state} />}
                  </div>
                )
              })}
            </div>
          </ScrollArea>
        )}
      </CardContent>
    </Card>
  )
}

function ProfileDetails({ state }: { state: Exclude<Revealed, "loading"> }) {
  if ("error" in state) return <div className="mt-2"><SectionError message={state.error} /></div>
  const { profile } = state
  return (
    <div className="mt-2 space-y-2 border-t pt-2">
      {!profile.has_password ? (
        <Badge variant="destructive"><LockOpen />Open network, no password</Badge>
      ) : profile.password ? (
        <div className="flex items-center gap-2">
          <code className="flex-1 rounded-md bg-muted px-2 py-1 font-mono text-sm break-all">{profile.password}</code>
          <CopyButton value={profile.password} />
        </div>
      ) : (
        <Badge variant="secondary"><ShieldAlert />Windows hides it (run as administrator)</Badge>
      )}
      <div className="flex flex-wrap gap-1.5">
        {profile.authentication.map((auth) => <Badge key={auth} variant="outline"><ShieldCheck />{auth}</Badge>)}
        {profile.connection_mode && <Badge variant="outline"><PlugZap />{profile.connection_mode}</Badge>}
        {profile.mac_randomization && <Badge variant="outline"><Fingerprint />Random MAC: {profile.mac_randomization}</Badge>}
        {profile.cost && <Badge variant="outline"><Receipt />{profile.cost}</Badge>}
      </div>
    </div>
  )
}
