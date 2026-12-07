import { useAuth } from "@/_core/hooks/useAuth";
import { useLocation } from "wouter";
import { useEffect, useState } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Search, FileText } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";

const brl = (v: string | null) => (v == null ? "—" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const dataBr = (d: string | Date | null) => (d ? new Date(d).toLocaleDateString("pt-BR") : "—");

const contractStatusColors: Record<string, string> = {
  pendente_elaboracao: "bg-slate-100 text-slate-800",
  em_elaboracao: "bg-blue-100 text-blue-800",
  contrato_enviado: "bg-amber-100 text-amber-800",
  contrato_assinado: "bg-green-100 text-green-800",
  troca_titularidade_pagamento: "bg-purple-100 text-purple-800",
  concluido: "bg-emerald-100 text-emerald-800",
  cancelado: "bg-red-100 text-red-800",
};

const contractStatusLabels: Record<string, string> = {
  pendente_elaboracao: "Pendente Elaboração",
  em_elaboracao: "Em Elaboração",
  contrato_enviado: "Contrato Enviado",
  contrato_assinado: "Contrato Assinado",
  troca_titularidade_pagamento: "Troca de Titularidade",
  concluido: "Concluído",
  cancelado: "Cancelado",
};


export default function Contracts() {
  const { user, isAuthenticated, loading } = useAuth();
  const [, navigate] = useLocation();
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const lista = trpc.contratos.listar.useQuery(undefined, { enabled: isAuthenticated });
  const utils = trpc.useUtils();
  const mudar = trpc.contratos.mudarStatus.useMutation({
    onSuccess: () => { toast.success("Situação do contrato atualizada"); utils.contratos.listar.invalidate(); },
    onError: (e) => toast.error(e.message),
  });
  const contratos = lista.data ?? [];

  useEffect(() => {
    if (!loading && !isAuthenticated) {
      navigate("/login");
    }
  }, [isAuthenticated, loading, navigate]);

  if (loading) {
    return <div className="flex items-center justify-center min-h-screen">Carregando...</div>;
  }

  if (!isAuthenticated) {
    return null;
  }

  const termo = searchTerm.toLowerCase();
  const filteredContracts = contratos.filter((contract) => {
    const matchesSearch = [contract.clientName, contract.endereco, contract.clientEmail, contract.imovelCodigo]
      .some((v) => (v ?? "").toLowerCase().includes(termo));
    const matchesStatus = filterStatus === "all" || contract.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  return (
    <DashboardLayout>
      <div className="space-y-8">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Gerenciamento de Contratos</h1>
            <p className="text-slate-600 mt-1">{lista.isLoading ? "Carregando contratos..." : `Total de ${contratos.length} contratos. Os novos chegam do CRM quando a reserva é assinada.`}</p>
          </div>
        </div>

        {/* Filters */}
        <Card className="border-0 shadow-sm">
          <CardContent className="pt-6">
            <div className="flex gap-4">
              <div className="flex-1">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <Input
                    placeholder="Buscar por cliente, email ou endereço..."
                    className="pl-10"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
              </div>
              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger className="w-56">
                  <SelectValue placeholder="Filtrar por status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os Status</SelectItem>
                  <SelectItem value="pendente_elaboracao">Pendente Elaboração</SelectItem>
                  <SelectItem value="em_elaboracao">Em Elaboração</SelectItem>
                  <SelectItem value="contrato_enviado">Contrato Enviado</SelectItem>
                  <SelectItem value="contrato_assinado">Contrato Assinado</SelectItem>
                  <SelectItem value="troca_titularidade_pagamento">Troca de Titularidade</SelectItem>
                  <SelectItem value="concluido">Concluído</SelectItem>
                  <SelectItem value="cancelado">Cancelado</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Table */}
        <Card className="border-0 shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="w-5 h-5" />
              Contratos Cadastrados
            </CardTitle>
            <CardDescription>Listagem completa de todos os contratos</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-slate-200">
                    <TableHead>Cliente</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Endereço</TableHead>
                    <TableHead>Valor</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Início</TableHead>
                                      </TableRow>
                </TableHeader>
                <TableBody>
                  {lista.error && (
                    <TableRow><TableCell colSpan={6} className="text-red-600">Não foi possível carregar: {lista.error.message}</TableCell></TableRow>
                  )}
                  {!lista.isLoading && !lista.error && filteredContracts.length === 0 && (
                    <TableRow><TableCell colSpan={6} className="text-slate-500">Nenhum contrato encontrado.</TableCell></TableRow>
                  )}
                  {filteredContracts.map((contract) => (
                    <TableRow key={contract.id} className="border-slate-200 hover:bg-slate-50">
                      <TableCell>
                        <div>
                          <p className="font-medium text-slate-900">{contract.clientName}</p>
                          <p className="text-xs text-slate-600">{[contract.clientEmail, contract.imovelCodigo && `Imóvel ${contract.imovelCodigo}`, contract.crmReservaId && "via CRM"].filter(Boolean).join(" · ")}</p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="capitalize">
                          {contract.locacaoTipo ?? "—"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-slate-600">
                        <p>{contract.endereco}</p>
                        {(() => {
                          const d = contract.imovelDados;
                          const caract = d ? [d.tipo, d.quartos != null && `${d.quartos} quarto${d.quartos === 1 ? "" : "s"}`, d.vagas != null && `${d.vagas} vaga${d.vagas === 1 ? "" : "s"}`, d.areaM2 != null && `${d.areaM2} m²`].filter(Boolean) : [];
                          const custos = [contract.condominio && `Condomínio ${brl(contract.condominio)}`, contract.iptu && `IPTU ${brl(contract.iptu)}`].filter(Boolean);
                          const dono = [contract.proprietario, contract.proprietarioTelefone].filter(Boolean).join(" · ");
                          return (
                            <>
                              {caract.length > 0 && <p className="text-xs text-slate-500">{caract.join(" · ")}</p>}
                              {custos.length > 0 && <p className="text-xs text-slate-500">{custos.join(" · ")}</p>}
                              {dono && <p className="text-xs text-slate-500">Proprietário: {dono}</p>}
                              {contract.contratoDados && (
                                <p className="text-xs text-slate-500">
                                  {[
                                    contract.contratoDados.matriculaRI && `Matrícula ${contract.contratoDados.matriculaRI}`,
                                    contract.contratoDados.inscricaoIptu && `IPTU ${contract.contratoDados.inscricaoIptu}`,
                                    contract.contratoDados.unidade,
                                    contract.contratoDados.prazoMeses && `${contract.contratoDados.prazoMeses} meses`,
                                    contract.contratoDados.diaVencimento && `vence dia ${contract.contratoDados.diaVencimento}`,
                                    contract.contratoDados.indiceReajuste && `reajuste ${contract.contratoDados.indiceReajuste.toUpperCase()}`,
                                  ].filter(Boolean).join(" · ")}
                                </p>
                              )}
                              {contract.canceladoMotivo && <p className="text-xs text-red-600">Cancelado: {contract.canceladoMotivo}</p>}
                            </>
                          );
                        })()}
                      </TableCell>
                      <TableCell className="font-medium">{brl(contract.valorAluguel)}</TableCell>
                      <TableCell>
                        <Select
                          value={contract.status ?? "pendente_elaboracao"}
                          disabled={mudar.isPending}
                          onValueChange={(status) => mudar.mutate({ id: contract.id, status: status as NonNullable<typeof contract.status> })}
                        >
                          <SelectTrigger className={`w-52 border-0 ${contractStatusColors[contract.status ?? "pendente_elaboracao"]}`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {Object.entries(contractStatusLabels).map(([v, l]) => (
                              <SelectItem key={v} value={v}>{l}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell className="text-sm text-slate-600">{dataBr(contract.dataInicioContrato)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
