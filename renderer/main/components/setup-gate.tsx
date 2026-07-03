// One-time onboarding: collect the user's Apple MusicKit credentials and hand
// them to the backend, which validates + stores them encrypted.

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Callout,
  Field,
  FieldGroup,
  FieldSet,
  Input,
  Text,
  Textarea,
  toast,
} from "@glaze/core/components";
import { KeyRound, Loader2 } from "lucide-react";

export function SetupGate() {
  const queryClient = useQueryClient();
  const [teamId, setTeamId] = useState("");
  const [keyId, setKeyId] = useState("");
  const [privateKey, setPrivateKey] = useState("");

  const save = useMutation({
    mutationFn: () =>
      window.glazeAPI.glaze.ipc.invoke("music:saveCredentials", {
        teamId,
        keyId,
        privateKey,
      }),
    onSuccess: () => {
      toast.success("Apple Music connected");
      queryClient.invalidateQueries({ queryKey: ["music", "status"] });
    },
    onError: (error: unknown) =>
      toast.error(error instanceof Error ? error.message : "Could not save credentials"),
  });

  const canSave =
    Boolean(teamId.trim() && keyId.trim() && privateKey.includes("BEGIN PRIVATE KEY")) && !save.isPending;

  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto flex max-w-xl flex-col gap-6 px-6 pb-12 pt-16">
        <div className="flex flex-col gap-2">
          <div className="flex size-12 items-center justify-center rounded-card bg-control">
            <KeyRound className="size-6 text-accent" />
          </div>
          <Text as="h1" variant="heading1">
            Connect Apple Music
          </Text>
          <Text color="secondary">
            Harmony plays through the Apple Music API. Add your MusicKit credentials once to start searching
            and listening.
          </Text>
        </div>

        <Callout color="blue">
          Create a key at developer.apple.com → Certificates, Identifiers &amp; Profiles → Keys, and enable
          MusicKit. Apple gives you a Key ID and an AuthKey_XXXX.p8 file to download. Your Team ID is under
          Membership details.
        </Callout>

        <FieldSet>
          <FieldGroup>
            <Field label="Team ID" description="Your 10-character Apple Developer Team ID.">
              <Input value={teamId} onChange={(e) => setTeamId(e.target.value)} placeholder="ABCDE12345" />
            </Field>
            <Field label="Key ID" description="The identifier of your MusicKit key.">
              <Input value={keyId} onChange={(e) => setKeyId(e.target.value)} placeholder="XYZ7890ABC" />
            </Field>
            <Field
              label="Private key (.p8)"
              description="Paste the full contents of your AuthKey file."
              orientation="vertical"
            >
              <Textarea
                value={privateKey}
                onChange={(e) => setPrivateKey(e.target.value)}
                rows={6}
                placeholder="-----BEGIN PRIVATE KEY-----&#10;…&#10;-----END PRIVATE KEY-----"
              />
            </Field>
          </FieldGroup>
        </FieldSet>

        <div className="flex items-center gap-3">
          <Button variant="accent" disabled={!canSave} onClick={() => save.mutate()}>
            {save.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Connecting…
              </>
            ) : (
              "Connect"
            )}
          </Button>
          <Text variant="small" color="tertiary">
            Stored encrypted on this Mac — never uploaded.
          </Text>
        </div>
      </div>
    </div>
  );
}
