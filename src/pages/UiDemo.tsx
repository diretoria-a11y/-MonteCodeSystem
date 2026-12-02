import { useState } from "react";
import { Popover } from "radix-ui";
import { Switch } from "@base-ui/react/switch";
import NumberFlow from "@number-flow/react";
import { toast } from "sonner";
import { Drawer } from "vaul";
import { Command } from "cmdk";
import { Button } from "@/components/ui/button";
import { NumberTicker } from "@/components/ui/number-ticker";
import { CardBody, CardContainer, CardItem } from "@/components/ui/3d-card";
import LiquidButton from "@/components/ui/liquid-button";
import { Shimmer } from "@/components/atoms/Shimmer";

// Página de demonstração das bibliotecas de UI instaladas (rota /ui-demo).
export default function UiDemo() {
  const [value, setValue] = useState(1234);
  const [checked, setChecked] = useState(false);

  return (
    <div className="mx-auto max-w-3xl space-y-10 p-8">
      <h1 className="text-3xl font-bold">Demo das bibliotecas de UI</h1>

      <section className="space-y-2">
        <h2 className="font-semibold">shadcn/ui + Sonner</h2>
        <Button onClick={() => toast.success("Olá do Sonner!")}>Mostrar toast</Button>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Radix (pacote radix-ui)</h2>
        <Popover.Root>
          <Popover.Trigger className="rounded border px-3 py-1">Abrir popover</Popover.Trigger>
          <Popover.Portal>
            <Popover.Content className="rounded border bg-white p-3 shadow" sideOffset={6}>
              Conteúdo do popover Radix
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Base UI</h2>
        <label className="flex items-center gap-3">
          <Switch.Root
            checked={checked}
            onCheckedChange={setChecked}
            className="relative h-6 w-10 rounded-full bg-neutral-300 data-[checked]:bg-neutral-900"
          >
            <Switch.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-white transition-transform data-[checked]:translate-x-[18px]" />
          </Switch.Root>
          {checked ? "Ligado" : "Desligado"}
        </label>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">NumberFlow + Magic UI (Number Ticker)</h2>
        <div className="flex items-center gap-4 text-2xl">
          <NumberFlow value={value} />
          <Button variant="outline" onClick={() => setValue(v => v + 111)}>+111</Button>
          <NumberTicker value={9876} className="text-2xl" />
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">cmdk</h2>
        <Command className="rounded border p-2" label="Menu de comandos">
          <Command.Input className="w-full border-b p-1 outline-none" placeholder="Digite um comando..." />
          <Command.List>
            <Command.Empty>Nada encontrado.</Command.Empty>
            <Command.Item className="cursor-pointer p-1 data-[selected=true]:bg-neutral-100">Reservas</Command.Item>
            <Command.Item className="cursor-pointer p-1 data-[selected=true]:bg-neutral-100">Contratos</Command.Item>
            <Command.Item className="cursor-pointer p-1 data-[selected=true]:bg-neutral-100">Relatórios</Command.Item>
          </Command.List>
        </Command>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Vaul</h2>
        <Drawer.Root>
          <Drawer.Trigger className="rounded border px-3 py-1">Abrir gaveta</Drawer.Trigger>
          <Drawer.Portal>
            <Drawer.Overlay className="fixed inset-0 bg-black/40" />
            <Drawer.Content className="fixed bottom-0 left-0 right-0 rounded-t-xl bg-white p-6">
              <Drawer.Title className="font-semibold">Gaveta do Vaul</Drawer.Title>
              <p>Arraste para baixo para fechar.</p>
            </Drawer.Content>
          </Drawer.Portal>
        </Drawer.Root>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">RareUI / ShitUI (Liquid Button)</h2>
        <LiquidButton text="Passe o mouse" />
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Beautiful UI (Shimmer)</h2>
        {/* Variáveis e animação que o Shimmer usa (vêm do foundation.css do Beautiful UI). */}
        <style>{`.bui-scope{--ink:oklch(0.247 0.006 258.361);--ink-3:oklch(0.695 0.009 264.505)}
@keyframes shimmer-text{from{background-position:150% center}to{background-position:-50% center}}`}</style>
        <div className="bui-scope text-xl">
          <Shimmer>Carregando dados...</Shimmer>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Aceternity UI (3D Card)</h2>
        <CardContainer>
          <CardBody className="h-auto w-80 rounded-xl border bg-neutral-50 p-6">
            <CardItem translateZ={50} className="text-xl font-bold">Card 3D</CardItem>
            <CardItem translateZ={60} as="p" className="mt-2 text-sm text-neutral-600">
              Passe o mouse para ver o efeito.
            </CardItem>
          </CardBody>
        </CardContainer>
      </section>
    </div>
  );
}
