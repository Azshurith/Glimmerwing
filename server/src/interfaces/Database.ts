// What the migrations read of the database itself.

/** A column as information_schema describes it. */
export interface ColumnInfo {
    name: string;
    type: string;
    nullable: string;
    dflt: string | null;
    extra: string;
    comment: string;
}
