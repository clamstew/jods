import { JodsElement } from "jods/element";
import { html } from "jods/html";
import "./tabs";

class SettingsBox extends JodsElement {
  static shadow = true;
  static styles = `:host { display: block; padding: 12px; border: 1px solid #ccc }`;

  render() {
    return html`
      <x-tabs data-testid="alerts">
        <x-tab name="mail">Mail</x-tab>
        <x-tab name="phone">Phone</x-tab>
        <x-panel name="mail">Alerts by mail</x-panel>
        <x-panel name="phone">Alerts by phone</x-panel>
      </x-tabs>
    `;
  }
}
SettingsBox.define("settings-box");
