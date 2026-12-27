// Edges are recorded during lookup, including missing targets, dynamic paths and composite fields.
// This keeps invalidation in sync with the actual alias grammar.
export class Dependencies {
  private forward = new Map<string, Set<string>>();

  private reverse = new Map<string, Set<string>>();

  public link(owner: string, target: string) {
    const targets = this.forward.get(owner) ?? new Set<string>();
    targets.add(target);
    this.forward.set(owner, targets);
    const owners = this.reverse.get(target) ?? new Set<string>();
    owners.add(owner);
    this.reverse.set(target, owners);
  }

  public forget(owner: string) {
    this.forward.get(owner)?.forEach((target) => {
      const owners = this.reverse.get(target);
      owners?.delete(owner);
      if (!owners?.size) this.reverse.delete(target);
    });
    this.forward.delete(owner);
  }

  public references(name: string) {
    return Array.from(this.forward.get(name) ?? []);
  }

  public affected(changed: Iterable<string>) {
    const affected = new Set(changed);
    // Set iteration visits newly added items and terminates even for cycles.
    for (const name of affected) {
      this.reverse.get(name)?.forEach((owner) => affected.add(owner));
    }
    return affected;
  }
}
