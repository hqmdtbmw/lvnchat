import { useEffect, useState } from "react";
import { BookmarkPlus, Plus, Trash2, Users } from "lucide-react";
import type { Participant } from "../../types/chat";
import {
  deleteCharacterFromVault,
  getSavedCharacters,
  saveCharacterToVault,
  type SavedCharacterEntry,
} from "../../core/storageService";
import { BrandAvatar } from "../../core/brandLogoEngine";

interface CharacterVaultPanelProps {
  participants: Participant[];
  onAddFromVault: (participant: Participant) => void;
  onToast: (msg: string) => void;
}

export function CharacterVaultPanel({
  participants,
  onAddFromVault,
  onToast,
}: CharacterVaultPanelProps) {
  const [vault, setVault] = useState<SavedCharacterEntry[]>([]);

  useEffect(() => {
    let active = true;
    void getSavedCharacters().then((list) => {
      if (active) setVault(list);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (person: Participant) => {
    const saved = await saveCharacterToVault(person);
    setVault((prev) => [saved, ...prev]);
    onToast(`Saved "${person.name}" to your Character Vault!`);
  };

  const handleDelete = async (id: string, name: string) => {
    await deleteCharacterFromVault(id);
    setVault((prev) => prev.filter((item) => item.id !== id));
    onToast(`Removed "${name}" from Vault.`);
  };

  const existingNames = new Set(
    participants.map((p) => p.name.trim().toLowerCase()),
  );

  return (
    <section
      className="vault-panel"
      aria-label="Character Vault"
      style={{
        marginTop: 14,
        padding: 12,
        borderRadius: 12,
        border: "1px solid var(--border, #e2e8f0)",
        background: "var(--panel-subtle, rgba(148, 163, 184, 0.06))",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 8,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            fontSize: 12,
            fontWeight: 700,
          }}
        >
          <Users size={14} />
          <span>Character Vault ({vault.length})</span>
        </div>
        <span style={{ fontSize: 11, opacity: 0.65 }}>
          Reuse cast & voices across stories
        </span>
      </div>

      {/* Quick-save current cast members */}
      {participants.length > 0 && (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 6,
            marginBottom: vault.length ? 10 : 0,
          }}
        >
          {participants.slice(0, 6).map((person) => (
            <button
              key={person.id}
              type="button"
              onClick={() => void handleSave(person)}
              title={`Save ${person.name} (avatar + voice + personality) to Vault`}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                padding: "4px 8px",
                borderRadius: 999,
                border: "1px solid var(--border, #cbd5e1)",
                background: "var(--surface, #fff)",
                fontSize: 11,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              <BookmarkPlus size={12} />
              <span>Save {person.name}</span>
            </button>
          ))}
        </div>
      )}

      {vault.length === 0 ? (
        <p style={{ fontSize: 11.5, opacity: 0.65, margin: "6px 0 0" }}>
          Save your favorite recurring characters here to drop them (with locked
          avatars & voices) into any future episode.
        </p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {vault.map((entry) => {
            const alreadyInCast = existingNames.has(
              entry.participant.name.trim().toLowerCase(),
            );
            return (
              <div
                key={entry.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  padding: "6px 8px",
                  borderRadius: 10,
                  background: "var(--surface, #fff)",
                  border: "1px solid var(--border, #e2e8f0)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    minWidth: 0,
                  }}
                >
                  <BrandAvatar participant={entry.participant} size="sm" />
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {entry.participant.name}
                    </div>
                    {entry.participant.voiceProfile?.accent && (
                      <div style={{ fontSize: 10.5, opacity: 0.65 }}>
                        Voice: {entry.participant.voiceProfile.accent}
                      </div>
                    )}
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                  <button
                    type="button"
                    disabled={alreadyInCast}
                    onClick={() =>
                      onAddFromVault({
                        ...entry.participant,
                        id: `vault-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      })
                    }
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      padding: "4px 8px",
                      borderRadius: 8,
                      border: "none",
                      background: alreadyInCast ? "#94a3b8" : "#008069",
                      color: "#fff",
                      fontSize: 11,
                      fontWeight: 600,
                      cursor: alreadyInCast ? "default" : "pointer",
                      opacity: alreadyInCast ? 0.6 : 1,
                    }}
                  >
                    <Plus size={12} />
                    <span>{alreadyInCast ? "In Cast" : "Add"}</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${entry.participant.name} from vault`}
                    onClick={() =>
                      void handleDelete(entry.id, entry.participant.name)
                    }
                    style={{
                      padding: 4,
                      border: "none",
                      background: "transparent",
                      color: "#ef4444",
                      cursor: "pointer",
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
