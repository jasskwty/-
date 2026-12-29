namespace CrimeEngine.Core.Model
{
    public enum CrimeCategory
    {
        Homicide,
        Assault,
        Burglary,
        Narcotics,
        Fraud
    }

    public enum Gender
    {
        Male,
        Female
    }

    public enum SubjectKind
    {
        Deceased,
        Injured,
        Owner,
        Institution
    }

    public enum MotiveKind
    {
        Inheritance,
        CoverEmbezzlement,
        Debt,
        Revenge,
        Blackmail,
        PartnershipDispute,
        InsurancePayout,
        SilenceWitness,
        Greed
    }

    public enum MethodKind
    {
        BluntForce,
        SharpForce,
        Poisoning,
        Firearm,
        Ligature,
        InsiderCode,
        DuplicateKey,
        ForcedEntry,
        ConcealedCargo,
        PharmacyDiversion,
        ForgedContracts,
        ShellCompanies,
        InflatedInvoices
    }

    public enum DeceptionKind
    {
        WipedScene,
        StagedBurglary,
        StagedAccident,
        PlantedEvidence,
        AlteredClock,
        FalseReport
    }

    public enum CulpritRole
    {
        None,
        Principal,
        Accomplice
    }

    public enum EnvironmentKind
    {
        VillaStudy,
        Apartment,
        JewelryStore,
        Warehouse,
        CorporateOffice,
        SuspectResidence,
        StorageUnit,
        Headquarters,
        InterrogationRoom,
        ForensicsLab,
        ProsecutorOffice
    }

    /// <summary>Named attachment points every searchable environment must provide.</summary>
    public enum AnchorKind
    {
        DeskTop,
        Drawer,
        FloorOpen,
        UnderRug,
        UnderFurniture,
        Shelf,
        Safe,
        DoorHandle,
        WindowFrame,
        WindowGlass,
        TrashBin,
        SeatCushion,
        SideTable,
        Counter,
        Cabinet,
        CeilingCorner,
        WallSurface,
        Computer,
        Body
    }

    public enum EvidenceNature
    {
        Physical,
        Trace,
        Digital,
        Document,
        Record,
        Testimony
    }

    public enum EvidenceLayer
    {
        Visible,
        Latent
    }

    public enum DiscoveryMethod
    {
        NakedEye,
        Magnifier,
        UvLight,
        FingerprintPowder,
        ObliqueAngle,
        Delivered
    }

    public enum ToolKind
    {
        None,
        Flashlight,
        UvLight,
        Magnifier,
        FingerprintPowder,
        EvidenceBag,
        Camera
    }

    public enum LabTestKind
    {
        Autopsy,
        MedicalExam,
        Fingerprint,
        Dna,
        Toxicology,
        Ballistics,
        PhoneExtraction,
        DocumentExam,
        FiberAnalysis,
        FootwearAnalysis,
        ToolmarkAnalysis,
        GlassFracture,
        VideoEnhancement,
        ComputerForensics,
        SubstanceAnalysis
    }

    public enum FactKind
    {
        PresenceAtScene,
        MeansLinked,
        MotiveEstablished,
        AlibiRefuted,
        AbsenceFromScene,
        EarlierPresence,
        SuspiciousCircumstance,
        InnocentExplanation,
        MethodEstablished,
        TimeEstablished,
        StagingExposed,
        FalseReportExposed,
        SecondaryCrimeLink,
        AccompliceLink,
        HiddenLocation
    }

    public enum StatementNature
    {
        Truth,
        GuiltyLie,
        SecretCoverLie
    }

    public enum TopicKind
    {
        Whereabouts,
        Relationship,
        LastContact,
        SceneAccess,
        Observations,
        Suspicions,
        Finances,
        AboutEvidence,
        Secret,
        FinalAccount
    }

    public enum SecretKind
    {
        TherapySessions,
        SecondJob,
        JobInterview,
        HiddenLoan,
        ForgedDegree,
        LeftPost,
        PrivateMarriage,
        RemovedLetter,
        RelativeInTreatment
    }

    public enum WarrantKind
    {
        AlibiRecords,
        SurveillanceFootage,
        BiometricSample,
        PhoneRecords,
        BankRecords,
        SearchResidence,
        SearchStorage,
        Wiretap,
        Arrest
    }

    public enum HeadwearKind
    {
        None,
        Ghutra,
        Hijab
    }

    public enum OutfitKind
    {
        Suit,
        ShirtAndTrousers,
        Dishdasha,
        Abaya,
        Workwear
    }
}
