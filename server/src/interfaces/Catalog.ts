// The catalog as the CatalogController keeps it.

/** One catalog table, both ways round: codes to ids and back, and which codes are switched off. */
export interface CatalogTable {
    ids: Map<string, number>;
    codes: Map<number, string>;
    off: Set<string>;
}

/** What every catalog row has: its id and code, whether it's switched on, and when it changed or was deleted. */
export interface CatalogRow {
    id: number;
    code: string;
    isEnabled: boolean;
    updatedAt: Date;
    deletedAt: Date | null;
}
