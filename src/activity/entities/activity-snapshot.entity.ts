import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity({ name: 'activity_snapshots' })
export class ActivitySnapshot {
  /** Always 'github': a single-row cache. */
  @PrimaryColumn({ type: 'varchar', length: 32 })
  id!: string;

  @Column({ type: 'jsonb' })
  payload!: { date: string; count: number }[];

  @Column({ name: 'fetched_at', type: 'timestamptz' })
  fetchedAt!: Date;
}
