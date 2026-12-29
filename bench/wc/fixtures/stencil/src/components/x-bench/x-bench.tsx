import { Component, Prop, h } from "@stencil/core";

export interface BenchRow {
  id: number;
  label: string;
}

@Component({
  tag: "x-bench",
  shadow: false,
})
export class XBench {
  @Prop({ mutable: true }) rows: BenchRow[] = [];

  render() {
    return (
      <table>
        <tbody>
          {this.rows.map((row) => (
            <tr key={row.id}>
              <td>{row.id}</td>
              <td>{row.label}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
}
