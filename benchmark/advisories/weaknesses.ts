export const weaknessGroups: Record<string, string[]> = {
  'missing login or permission check': [
    ...['CWE-284', 'CWE-285', 'CWE-287', 'CWE-288', 'CWE-306', 'CWE-639', 'CWE-862', 'CWE-863']
  ],
  'files outside the allowed folder': ['CWE-22', 'CWE-23', 'CWE-36', 'CWE-59', 'CWE-73'],
  'commands or code run by the input': ['CWE-74', 'CWE-77', 'CWE-78', 'CWE-88', 'CWE-94', 'CWE-95'],
  'requests to addresses of the attacker': ['CWE-601', 'CWE-918'],
  'calls accepted from any web page': ['CWE-346', 'CWE-350', 'CWE-352', 'CWE-942', 'CWE-1385'],
  'data or secrets shown': ['CWE-200', 'CWE-201', 'CWE-209', 'CWE-312', 'CWE-522', 'CWE-532'],
  'memory or time without a limit': ['CWE-400', 'CWE-409', 'CWE-770', 'CWE-1333']
}
