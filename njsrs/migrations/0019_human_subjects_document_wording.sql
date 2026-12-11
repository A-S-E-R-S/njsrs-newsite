UPDATE document_requirements
SET name = 'Human-subjects review, consent, exemption, or supervision records',
    description = 'For projects involving people or surveys, upload the applicable school, university, mentor, IRB, or exemption record, plus informed-consent or assent materials when they were used. NJSRS does not require a separate pre-registration approval step; this is reviewed with your project materials.'
WHERE id = 'njsrs-student-irb';
