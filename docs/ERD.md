# ERD — TIMNORA

ERD ini adalah rancangan awal untuk MVP. Relasi dan kolom dapat disesuaikan saat implementasi, tetapi isolasi workspace dan keamanan koneksi wajib dipertahankan.

```mermaid
erDiagram
  USER ||--o{ WORKSPACE : owns
  USER ||--o{ WORKSPACE_MEMBER : joins
  WORKSPACE ||--o{ WORKSPACE_MEMBER : has
  WORKSPACE ||--o{ OFFICE : contains
  OFFICE ||--o{ OFFICE_ROOM : has
  OFFICE ||--o{ AGENT : employs
  OFFICE_ROOM o|--o{ AGENT : hosts
  AGENT ||--o{ AGENT_CONNECTION : connects
  AGENT ||--o{ AGENT_ACTIVITY : performs
  AGENT ||--o{ AGENT_REPORT : submits
  WORKSPACE ||--o{ OFFICE_TEMPLATE : publishes
  OFFICE_TEMPLATE ||--o{ TEMPLATE_INSTALLATION : installed_as
  WORKSPACE ||--o{ TEMPLATE_INSTALLATION : installs
  WORKSPACE ||--o{ SUBSCRIPTION : has
  WORKSPACE ||--o{ USAGE_RECORD : tracks
  WORKSPACE ||--o{ ACTIVITY_LOG : records

  USER {
    string id PK
    string name
    string email UK
    string password_hash
    datetime created_at
  }
  WORKSPACE {
    string id PK
    string owner_id FK
    string name
    string slug UK
    datetime created_at
  }
  WORKSPACE_MEMBER {
    string id PK
    string workspace_id FK
    string user_id FK
    string role
    datetime joined_at
  }
  OFFICE {
    string id PK
    string workspace_id FK
    string name
    string theme
    json layout_config
    datetime created_at
  }
  OFFICE_ROOM {
    string id PK
    string office_id FK
    string name
    string room_type
    float position_x
    float position_y
    float position_z
  }
  AGENT {
    string id PK
    string office_id FK
    string room_id FK
    string name
    string role
    string status
    json avatar_config
    datetime last_seen_at
  }
  AGENT_CONNECTION {
    string id PK
    string agent_id FK
    string connection_type
    string external_agent_id
    string secret_hash
    string token_prefix
    string status
    datetime last_connected_at
  }
  AGENT_ACTIVITY {
    string id PK
    string agent_id FK
    string connection_id FK
    string external_event_id
    string activity_type
    string title
    string description
    string status
    datetime started_at
    datetime completed_at
    datetime created_at
  }
  AGENT_REPORT {
    string id PK
    string agent_id FK
    string summary
    json pending_items
    json urgent_items
    json metrics
    datetime created_at
  }
  OFFICE_TEMPLATE {
    string id PK
    string creator_workspace_id FK
    string name
    string description
    string category
    json configuration
    int price_minor
    string visibility
  }
  TEMPLATE_INSTALLATION {
    string id PK
    string workspace_id FK
    string template_id FK
    datetime installed_at
  }
  SUBSCRIPTION {
    string id PK
    string workspace_id FK
    string plan_code
    string status
    string provider
    string provider_reference
    datetime current_period_start
    datetime current_period_end
  }
  USAGE_RECORD {
    string id PK
    string workspace_id FK
    string usage_type
    int quantity
    string reference_id
    datetime created_at
  }
  ACTIVITY_LOG {
    string id PK
    string workspace_id FK
    string actor_user_id FK
    string event_type
    json metadata
    datetime created_at
  }
```

## Aturan relasi dan indeks

- `WorkspaceMember`: kombinasi `workspaceId + userId` harus unik.
- `OfficeTemplate`: template publik boleh dipasang oleh banyak workspace; konfigurasi pemasangan disalin/di-version agar perubahan template sumber tidak merusak kantor pengguna.
- `AgentConnection.secretHash`: simpan hash token saja. Token mentah hanya ditampilkan saat dibuat dan tidak dapat dibaca ulang.
- `AgentActivity`: buat unique constraint gabungan `connectionId + externalEventId` bila external event ID tersedia untuk idempotensi.
- Tambahkan indeks pada `workspaceId`, `officeId`, `agentId`, `createdAt`, dan status yang sering difilter.
- Semua akses harus melewati otorisasi workspace; jangan mengandalkan ID acak sebagai mekanisme keamanan.
