export const mcpTools = {
  queryCatalog: 'requirements_query_catalog',
  getImportSchema: 'requirements_get_import_schema',
  getImportInstruction: 'requirements_get_import_instruction',
  manageImport: 'requirements_manage_import',
  manageNeedsReference: 'requirements_manage_needs_reference',
  manageNormReference: 'requirements_manage_norm_reference',
  getRequirement: 'requirements_get_requirement',
  manageRequirement: 'requirements_manage_requirement',
  transitionRequirement: 'requirements_transition_requirement',
  listSpecifications: 'requirements_list_specifications',
  getSpecificationItems: 'requirements_get_specification_items',
  listGraduationTargetAreas: 'requirements_list_graduation_target_areas',
  graduateLocalRequirement: 'requirements_graduate_local_requirement',
  addToSpecification: 'requirements_add_to_specification',
  removeFromSpecification: 'requirements_remove_from_specification',
  listImprovementSuggestions: 'requirements_list_improvement_suggestions',
  manageImprovementSuggestion: 'requirements_manage_improvement_suggestion',
} as const

export type McpToolName = (typeof mcpTools)[keyof typeof mcpTools]
