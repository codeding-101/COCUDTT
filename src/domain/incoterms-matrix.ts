import type { Incoterm } from './enums.js';

export type IncotermGroup = 'E' | 'F' | 'C' | 'D';

/**
 * ICC Incoterms® 2020 官方 A1–A10 / B1–B10 核心义务对照模型。
 * 仅用于专业合规提示与条款对照展示，不替代实际合同与 ICC 官方正式文本。
 */
export interface IncotermObligationProfile {
  incoterm: Incoterm;
  english_name: string;
  chinese_name: string;
  group: IncotermGroup;
  mode_scope: 'ANY' | 'SEA_AND_INLAND_WATERWAY';
  mode_label: string;
  /** A2/B2 交货与接收 */
  delivery_obligation: string;
  /** A3/B3 风险转移临界点 */
  risk_transfer: string;
  /** A4/B4 主运输合同 */
  main_carriage: string;
  /** A5/B5 货运保险 */
  insurance_obligation: string;
  /** A7/B7 出口清关与许可证 */
  export_clearance: string;
  /** A7/B7 进口清关与税费 */
  import_clearance: string;
  /** A2/A9 装卸与关键费用分界 */
  loading_unloading: string;
  /** 风险转移点与主运费支付终点是否分离 */
  cost_risk_separated: boolean;
  /** ICC 2020 是否推荐用于集装箱货物 */
  container_suitable: boolean;
  /** 集装箱货物替代建议术语 */
  container_alternative: 'FCA' | 'CPT' | 'CIP' | null;
}

export const INCOTERMS_2020_MATRIX: Record<Incoterm, IncotermObligationProfile> = {
  EXW: {
    incoterm: 'EXW',
    english_name: 'Ex Works',
    chinese_name: '工厂交货',
    group: 'E',
    mode_scope: 'ANY',
    mode_label: '任何单一或多种运输方式',
    delivery_obligation: '卖方在指定交货地点（通常为工厂或仓库）将备妥货物置于买方处置之下即完成交货',
    risk_transfer: '货物在指定地点置于买方处置之下时（尚未装上买方收货车辆）',
    main_carriage: '买方负责全部运输安排与费用',
    insurance_obligation: '双方均无向对方订立保险合同的义务',
    export_clearance: '买方办理并承担费用（卖方仅协助提供必要信息）',
    import_clearance: '买方办理并承担全部进口税费',
    loading_unloading: '卖方无装车义务；买方承担装货、起运至目的地的全部装卸与运输费用',
    cost_risk_separated: false,
    container_suitable: true,
    container_alternative: null,
  },
  FCA: {
    incoterm: 'FCA',
    english_name: 'Free Carrier',
    chinese_name: '货交承运人',
    group: 'F',
    mode_scope: 'ANY',
    mode_label: '任何单一或多种运输方式',
    delivery_obligation: '卖方场所交货：装上买方运输工具；其他指定地点交货：运至该点、在卖方车辆上备妥待卸即交货',
    risk_transfer: '在指定交货地点完成交货（装上买方车辆或备妥待卸）交付承运人时',
    main_carriage: '买方订立自指定交货地点起的运输合同并承担运费',
    insurance_obligation: '双方均无向对方订立保险合同的义务',
    export_clearance: '卖方办理出口清关并承担相关税费',
    import_clearance: '买方办理进口清关并承担进口税费',
    loading_unloading: '卖方场所交货由卖方装车；其他地点交货由买方负责从卖方车辆卸货',
    cost_risk_separated: false,
    container_suitable: true,
    container_alternative: null,
  },
  FAS: {
    incoterm: 'FAS',
    english_name: 'Free Alongside Ship',
    chinese_name: '装运港船边交货',
    group: 'F',
    mode_scope: 'SEA_AND_INLAND_WATERWAY',
    mode_label: '仅限海运及内河水运',
    delivery_obligation: '卖方将货物置于指定装运港买方指定船舶的船边（码头或驳船上）',
    risk_transfer: '货物置于指定装运港船边时',
    main_carriage: '买方订立自装运港起的海上运输合同并支付运费',
    insurance_obligation: '双方均无向对方订立保险合同的义务',
    export_clearance: '卖方办理出口清关并承担费用',
    import_clearance: '买方办理进口清关并承担进口税费',
    loading_unloading: '卖方承担运至船边前的费用；装船及后续费用由买方承担',
    cost_risk_separated: false,
    container_suitable: false,
    container_alternative: 'FCA',
  },
  FOB: {
    incoterm: 'FOB',
    english_name: 'Free On Board',
    chinese_name: '装运港船上交货',
    group: 'F',
    mode_scope: 'SEA_AND_INLAND_WATERWAY',
    mode_label: '仅限海运及内河水运',
    delivery_obligation: '卖方在指定装运港将货物装上买方指定的船舶',
    risk_transfer: '货物在指定装运港装上船时',
    main_carriage: '买方订立自装运港起的主运输合同并支付运费',
    insurance_obligation: '双方均无向对方订立保险合同的义务',
    export_clearance: '卖方办理出口清关并承担费用',
    import_clearance: '买方办理进口清关并承担进口税费',
    loading_unloading: '卖方承担装船前及装船费用；主运费与目的港卸货费用由买方承担（班轮/变形条款另核合同）',
    cost_risk_separated: false,
    container_suitable: false,
    container_alternative: 'FCA',
  },
  CFR: {
    incoterm: 'CFR',
    english_name: 'Cost and Freight',
    chinese_name: '成本加运费',
    group: 'C',
    mode_scope: 'SEA_AND_INLAND_WATERWAY',
    mode_label: '仅限海运及内河水运',
    delivery_obligation: '卖方在装运港将货物装上船，并订立运至指定目的港的运输合同',
    risk_transfer: '货物在装运港装上船时（风险与运费终点分离）',
    main_carriage: '卖方订立运输合同并支付至指定目的港的正常运费',
    insurance_obligation: '双方均无向对方订立保险合同的义务（海运途损风险由买方承担）',
    export_clearance: '卖方办理出口清关并承担费用',
    import_clearance: '买方办理进口清关并承担进口税费',
    loading_unloading: '卖方承担装船费；目的港卸货费若未包含在卖方运输合同内则由买方承担',
    cost_risk_separated: true,
    container_suitable: false,
    container_alternative: 'CPT',
  },
  CIF: {
    incoterm: 'CIF',
    english_name: 'Cost, Insurance and Freight',
    chinese_name: '成本、保险费加运费',
    group: 'C',
    mode_scope: 'SEA_AND_INLAND_WATERWAY',
    mode_label: '仅限海运及内河水运',
    delivery_obligation: '卖方在装运港将货物装上船，并订立运至指定目的港的运输与保险合同',
    risk_transfer: '货物在装运港装上船时（风险与运费/保费终点分离）',
    main_carriage: '卖方订立运输合同并支付至指定目的港的正常运费',
    insurance_obligation: '卖方必须投保，最低为协会货物条款 ICC(C)（平安险级别），保额不低于合同价 110%',
    export_clearance: '卖方办理出口清关并承担费用',
    import_clearance: '买方办理进口清关并承担进口税费',
    loading_unloading: '卖方承担装船费；目的港卸货费若未包含在卖方运输合同内则由买方承担',
    cost_risk_separated: true,
    container_suitable: false,
    container_alternative: 'CIP',
  },
  CPT: {
    incoterm: 'CPT',
    english_name: 'Carriage Paid To',
    chinese_name: '运费付至',
    group: 'C',
    mode_scope: 'ANY',
    mode_label: '任何单一或多种运输方式',
    delivery_obligation: '卖方将货物交给其指定的承运人（多式联运通常为第一承运人），并支付运费至指定目的地',
    risk_transfer: '货物在起运地交付第一承运人时（风险与运费终点分离）',
    main_carriage: '卖方订立运输合同并支付至指定目的地的正常运费',
    insurance_obligation: '双方均无向对方订立保险合同的义务（在途风险由买方承担）',
    export_clearance: '卖方办理出口清关并承担费用',
    import_clearance: '买方办理进口清关并承担进口税费',
    loading_unloading: '卖方承担交货前费用及运输合同约定范围内的装卸费；额外目的地卸货费由买方承担',
    cost_risk_separated: true,
    container_suitable: true,
    container_alternative: null,
  },
  CIP: {
    incoterm: 'CIP',
    english_name: 'Carriage and Insurance Paid To',
    chinese_name: '运费和保险费付至',
    group: 'C',
    mode_scope: 'ANY',
    mode_label: '任何单一或多种运输方式',
    delivery_obligation: '卖方将货物交给其指定的承运人，并订立运至指定目的地的运输及高标准保险合同',
    risk_transfer: '货物在起运地交付第一承运人时（风险与运费/保费终点分离）',
    main_carriage: '卖方订立运输合同并支付至指定目的地的正常运费',
    insurance_obligation: '卖方必须投保，Incoterms® 2020 起默认升级为协会货物条款 ICC(A)（一切险级别），保额 ≥ 合同价 110%',
    export_clearance: '卖方办理出口清关并承担费用',
    import_clearance: '买方办理进口清关并承担进口税费',
    loading_unloading: '卖方承担交货前费用及运输合同内含装卸费；合同外目的地卸货费由买方承担',
    cost_risk_separated: true,
    container_suitable: true,
    container_alternative: null,
  },
  DAP: {
    incoterm: 'DAP',
    english_name: 'Delivered at Place',
    chinese_name: '目的地交货',
    group: 'D',
    mode_scope: 'ANY',
    mode_label: '任何单一或多种运输方式',
    delivery_obligation: '卖方将货物运至指定目的地，在到达运输工具上备妥待卸交由买方处置',
    risk_transfer: '货物在指定目的地到达运输工具上备妥待卸时',
    main_carriage: '卖方订立运输合同并承担运至指定目的地的全部运输费用与风险',
    insurance_obligation: '双方均无向对方订立保险合同的义务（卖方自负在途风险，通常自行投保）',
    export_clearance: '卖方办理出口及过境清关并承担费用',
    import_clearance: '买方办理进口清关并承担进口关税与税费',
    loading_unloading: '卖方无目的地卸货义务；买方承担卸货作业及费用（运输合同已含者除外）',
    cost_risk_separated: false,
    container_suitable: true,
    container_alternative: null,
  },
  DPU: {
    incoterm: 'DPU',
    english_name: 'Delivered at Place Unloaded',
    chinese_name: '卸货地交货',
    group: 'D',
    mode_scope: 'ANY',
    mode_label: '任何单一或多种运输方式',
    delivery_obligation: '卖方将货物运至指定目的地并从到达运输工具上卸载后，交由买方处置',
    risk_transfer: '货物在指定目的地完成卸货并置于买方处置之下时',
    main_carriage: '卖方订立运输合同并承担运至指定目的地及卸货的全部费用与风险',
    insurance_obligation: '双方均无向对方订立保险合同的义务（卖方自负在途及卸货风险）',
    export_clearance: '卖方办理出口及过境清关并承担费用',
    import_clearance: '买方办理进口清关并承担进口关税与税费',
    loading_unloading: '唯一要求卖方承担目的地卸货作业及卸货费用的 Incoterms® 2020 术语',
    cost_risk_separated: false,
    container_suitable: true,
    container_alternative: null,
  },
  DDP: {
    incoterm: 'DDP',
    english_name: 'Delivered Duty Paid',
    chinese_name: '完税后交货',
    group: 'D',
    mode_scope: 'ANY',
    mode_label: '任何单一或多种运输方式',
    delivery_obligation: '卖方完成出口及进口清关纳税后，在指定目的地到达运输工具上备妥待卸交付买方',
    risk_transfer: '货物在指定目的地到达运输工具上备妥待卸时',
    main_carriage: '卖方订立运输合同并承担运至指定目的地的全部运输费用与风险',
    insurance_obligation: '双方均无向对方订立保险合同的义务（卖方自负至目的地的全部在途风险）',
    export_clearance: '卖方办理出口及过境清关并承担费用',
    import_clearance: '卖方办理进口清关并承担全部进口关税、消费税与进口增值税',
    loading_unloading: '卖方无目的地卸货义务；买方承担卸货费用（运输合同已含者除外）',
    cost_risk_separated: false,
    container_suitable: true,
    container_alternative: null,
  },
};
